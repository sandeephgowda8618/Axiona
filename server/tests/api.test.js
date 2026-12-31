require('./setup');
const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../src/app');
const pipelineDB = require('../src/services/pipelineDatabase');
const ragClient = require('../src/services/ragClient');
const jwt = require('jsonwebtoken');
const { Quiz } = require('../src/models/Quiz');
const { User } = require('../src/models/User');
const { signToken } = require('../src/services/tokens');

const tokens = {};
const as = (uid) => ({ Authorization: `Bearer ${tokens[uid]}` });
const question = (id, extra) => ({
  id, question: `Question ${id}`, explanation: 'Because', marks: 2, timeLimit: 60, difficulty: 'easy', ...extra
});

let quiz;

beforeAll(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  await pipelineDB.connect();
  for (const id of ['alice', 'bob']) {
    const user = await User.create({ _id: id, fullName: id, email: `${id}@example.com`, passwordHash: 'unused' });
    tokens[id] = signToken(user);
  }
  quiz = await Quiz.create({
    title: 'OS', description: 'Scheduling', subject: 'Operating Systems', category: 'OS',
    difficulty: 'Beginner', totalQuestions: 3, maxMarks: 6, duration: 10, passingMarks: 3,
    maxAttempts: 2, createdBy: 'teacher',
    questions: [
      question('q1', { type: 'single-choice', options: ['FCFS', 'SJF'], correctAnswer: 'SJF' }),
      question('q2', { type: 'multiple-choice', options: ['a', 'b', 'c'], correctAnswer: ['a', 'c'] }),
      question('q3', { type: 'numerical', correctAnswer: 7 })
    ]
  });
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  await pipelineDB.db.dropDatabase();
  await pipelineDB.disconnect();
});

describe('catalogue', () => {
  const { updateCatalog } = require('../scripts/updateCatalog');

  test('fixes book names, hides the unreadable book and adds videos only once', async () => {
    const books = pipelineDB.db.collection('reference_books');
    await books.insertMany([
      { _id: 'book_087', title: 'Foundations of Computational Theory and Logic', author: 'Academic Press', key_concepts: ['Logic'] },
      { _id: 'book_081', title: 'Book 001' }
    ]);
    const preview = await updateCatalog({ apply: false });
    expect(preview.books).toBe(1);
    expect((await books.findOne({ _id: 'book_087' })).author).toBe('Academic Press');

    await updateCatalog({ apply: true });
    expect(await updateCatalog({ apply: true })).toEqual({ books: 0, videos: 0 });
    const list = await request(app).get('/api/pipeline/books?limit=1000');
    expect(list.body.data.map(({ title, author }) => ({ title, author }))).toEqual([
      { title: 'Learning Azure DocumentDB', author: 'Riccardo Becker' }
    ]);
    const { body } = await request(app).get('/api/videos?limit=500');
    expect(body.data).toHaveLength(preview.videos);

    const [video] = body.data;
    expect((await request(app).post(`/api/videos/${video._id}/save`).set(as('alice'))).body.isSaved).toBe(true);
    const saved = await request(app).get('/api/videos/saved').set(as('alice'));
    expect(saved.body.data.map(item => item._id)).toEqual([video._id]);
  });
});

test('study materials are listed in lecture order, without hidden or missing files', async () => {
  const material = (id, title, extra) => ({ _id: id, title, subject: 'Operating Systems', semester: 4, unit: 1, gridfs_id: 'f', ...extra });
  await pipelineDB.db.collection('pes_materials').insertMany([
    material('m10', 'Lecture 10'), material('m2', 'Lecture 2', { page_keys: ['k'] }),
    material('old', 'Lecture 1', { hidden: true }), material('gone', 'Lecture 3', { gridfs_id: null })
  ]);
  const { body } = await request(app).get('/api/pipeline/studypes/subjects');
  expect(body.subjects['Operating Systems'].units['Unit 1'].map(m => m.title)).toEqual(['Lecture 2', 'Lecture 10']);
});

describe('authentication', () => {
  test.each([
    ['get', '/api/pipeline/notes/user/alice'],
    ['get', '/api/pipeline/roadmap/alice'],
    ['post', '/api/pipeline/roadmap/generate'],
    ['post', '/api/pipeline/workspace/chat'],
    ['get', '/api/pipeline/saved-materials/user/alice'],
    ['get', '/api/notes/user/alice'],
    ['get', '/api/highlights/pdf/x'],
    ['post', '/api/meetings']
  ])('%s %s needs a token', async (method, url) => {
    expect((await request(app)[method](url)).status).toBe(401);
  });

  test('a made-up token is rejected', async () => {
    const res = await request(app).get('/api/pipeline/roadmap/alice').set('Authorization', 'Bearer nonsense');
    expect(res.status).toBe(401);
  });

  test('unsigned, wrongly signed and expired tokens are rejected', async () => {
    const claims = { sub: 'alice', version: 0 };
    const bad = [
      jwt.sign(claims, '', { algorithm: 'none' }),
      jwt.sign(claims, 'fallback-secret'),
      jwt.sign(claims, process.env.JWT_SECRET, { expiresIn: -1 })
    ];
    for (const token of bad) {
      const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(401);
    }
  });

  test('register, log in, change password', async () => {
    const account = { fullName: 'Asha', email: 'Asha@Example.com', password: 'correct horse' };
    const login = (password) => request(app).post('/api/auth/login').send({ email: 'asha@example.com', password });

    expect((await request(app).post('/api/auth/register').send({ ...account, password: 'short' })).status).toBe(400);
    const registered = await request(app).post('/api/auth/register').send(account);
    expect(registered.status).toBe(201);
    expect(JSON.stringify(registered.body)).not.toMatch(/passwordHash|tokenVersion/);
    expect((await request(app).post('/api/auth/register').send(account)).status).toBe(409);

    expect((await login('wrong password')).status).toBe(401);
    expect((await request(app).post('/api/auth/login').send({ email: { $ne: null }, password: 'x' })).status).toBe(400);
    const { token } = (await login(account.password)).body;
    const me = (value) => request(app).get('/api/auth/me').set('Authorization', `Bearer ${value}`);
    expect((await me(token)).body.user.email).toBe('asha@example.com');

    const changed = await request(app).put('/api/auth/password').set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: account.password, newPassword: 'battery staple' });
    expect(changed.status).toBe(200);
    expect((await me(token)).status).toBe(401); // the old token stops working
    expect((await me(changed.body.token)).status).toBe(200);
    expect((await login('battery staple')).status).toBe(200);
  });

  test("another student's roadmap is forbidden", async () => {
    expect((await request(app).get('/api/pipeline/roadmap/alice').set(as('bob'))).status).toBe(403);
  });
});

test("notes cannot be created for, edited by or deleted by someone else", async () => {
  const body = { userId: 'alice', title: 'Deadlock', content: 'Four conditions' };
  expect((await request(app).post('/api/pipeline/notes').set(as('bob')).send(body)).status).toBe(403);

  const created = await request(app).post('/api/pipeline/notes').set(as('alice')).send(body);
  expect(created.status).toBe(201);
  const url = `/api/pipeline/notes/${created.body.data._id}`;
  expect((await request(app).put(url).set(as('bob')).send({ title: 'x' })).status).toBe(404);
  expect((await request(app).delete(url).set(as('bob'))).status).toBe(404);
  expect((await request(app).delete(url).set(as('alice'))).status).toBe(200);
});

describe('quizzes', () => {
  test('answers are hidden until submission', async () => {
    const byId = await request(app).get(`/api/quizzes/${quiz.id}`);
    const questions = await request(app).get(`/api/quizzes/${quiz.id}/questions`).set(as('alice'));
    expect(byId.status).toBe(200);
    expect(questions.status).toBe(200);
    expect(JSON.stringify([byId.body, questions.body])).not.toMatch(/correctAnswer|explanation/);
  });

  test('filter values load', async () => {
    const res = await request(app).get('/api/quizzes/meta/subjects');
    expect(res.body.data).toEqual(['Operating Systems']);
  });

  test('submitting grades, saves and enforces the attempt limit', async () => {
    const submit = () => request(app).post(`/api/quizzes/${quiz.id}/submit`).set(as('alice'))
      .send({ answers: { q1: 'SJF', q2: ['c', 'a'], q3: 'wrong' }, timeSpent: 42 });

    const res = await submit();
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      score: 4, totalMarks: 6, percentage: 67, passed: true, correctAnswers: 2, totalQuestions: 3, status: 'graded'
    });

    const mine = await request(app).get('/api/quizzes/attempts/me').set(as('alice'));
    const others = await request(app).get('/api/quizzes/attempts/me').set(as('bob'));
    expect(mine.body.data).toHaveLength(1);
    expect(others.body.data).toHaveLength(0);

    expect((await submit()).status).toBe(201);
    expect((await submit()).status).toBe(409);
  });
});

describe('AI service', () => {
  afterEach(() => jest.restoreAllMocks());

  test('chat says the service is down instead of inventing an answer', async () => {
    const res = await request(app).post('/api/pipeline/workspace/chat').set(as('alice'))
      .send({ question: 'What is paging?' });
    expect(res.status).toBe(503);
  });

  const { Readable } = require('stream');
  const streamOf = (...events) => Readable.from([Buffer.from(events.map(e => JSON.stringify(e) + '\n').join(''))]);
  const ask = (who, body) => request(app).post('/api/pipeline/workspace/chat').set(as(who)).send(body);
  const history = (who) => request(app).get('/api/pipeline/workspace/chat/history?pdfId=pes_1').set(as(who));

  test('the tutor streams, remembers the conversation and keeps it private', async () => {
    const done = { type: 'done', answer: 'Frames [p. 3]', sources: [{ page: 3, snippet: 's' }], covered: true, cited: true };
    const chat = jest.spyOn(ragClient, 'chat').mockImplementation(async () => streamOf({ type: 'token', text: 'Frames' }, done));

    const res = await ask('alice', { question: 'What is paging?', pdfId: 'pes_1', currentPage: 2, userId: 'bob' });
    expect(res.status).toBe(200);
    expect(res.text.trim().split('\n').map(line => JSON.parse(line).type)).toEqual(['token', 'done']);

    await ask('alice', { question: 'An example?', pdfId: 'pes_1' });
    expect(chat.mock.calls[1][0].history).toEqual([{ question: 'What is paging?', answer: 'Frames [p. 3]' }]);

    expect((await history('alice')).body.data.map(turn => turn.question)).toEqual(['What is paging?', 'An example?']);
    expect((await history('bob')).body.data).toEqual([]);

    await request(app).delete('/api/pipeline/workspace/chat/history?pdfId=pes_1').set(as('bob'));
    expect((await history('alice')).body.data).toHaveLength(2);
    await request(app).delete('/api/pipeline/workspace/chat/history?pdfId=pes_1').set(as('alice'));
    expect((await history('alice')).body.data).toEqual([]);
  });

  test('a course conversation is separate from the PDF conversation', async () => {
    const chat = jest.spyOn(ragClient, 'chat').mockImplementation(async () => streamOf({ type: 'done', answer: 'A', sources: [] }));
    await ask('alice', { question: 'Q', pdfId: 'pes_1', course: 'UE24CS242B' });
    expect(chat.mock.calls[0][0]).toMatchObject({ pdf_id: 'pes_1', course: 'UE24CS242B' });
    expect((await history('alice')).body.data).toEqual([]);
    const course = await request(app).get('/api/pipeline/workspace/chat/history?course=UE24CS242B').set(as('alice'));
    expect(course.body.data).toHaveLength(1);
  });

  test('a failed answer is not saved', async () => {
    jest.spyOn(ragClient, 'chat').mockResolvedValue(streamOf({ type: 'error', message: 'down' }));
    expect((await ask('alice', { question: 'Q', pdfId: 'pes_1' })).text).toContain('down');
    expect((await history('alice')).body.data).toEqual([]);
  });

  test("the roadmap receives the student's real answers and hours", async () => {
    const roadmap = jest.spyOn(ragClient, 'roadmap')
      .mockResolvedValue({ phases: [], analytics: { total_estimated_hours: 40 } });
    const tricky = '"""); import os #';
    const res = await request(app).post('/api/pipeline/roadmap/generate').set(as('alice')).send({
      userId: 'alice', domain: 'Machine Learning', hours_per_week: 5,
      userAnswers: [{ question_id: 'q1', answer: tricky }]
    });
    expect(res.status).toBe(200);
    expect(roadmap.mock.calls[0][0]).toMatchObject({
      subject: 'Machine Learning', hours_per_week: 5, answers: [{ question_id: 'q1', answer: tricky }]
    });
    expect(res.body.data.timeline).toBe('8 weeks');
  });
});

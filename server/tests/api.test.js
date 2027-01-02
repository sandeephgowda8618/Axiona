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

test('requests that arrive before the content database is open all wait for it', async () => {
  await pipelineDB.disconnect();
  const answers = await Promise.all([1, 2, 3].map(() => request(app).get('/api/roadmap').set(as('alice'))));
  expect(answers.map(({ status }) => status)).toEqual([404, 404, 404]);
});

describe('study activity', () => {
  const send = (body, who = 'alice') => request(app).post('/api/activity').set(as(who)).send(body);
  const summary = async (day, who = 'alice') =>
    (await request(app).get(`/api/activity/summary?day=${day}`).set(as(who))).body.data;

  test('adds up study time per day, counts the streak and remembers the page', async () => {
    const pdf = { id: 'pdf_1', kind: 'material', title: 'Threads', position: 7, total: 20 };
    await send({ day: '2026-03-01', seconds: 60 });               // Sunday, the week before
    await send({ day: '2026-03-02', seconds: 90, item: pdf });
    await send({ day: '2026-03-03', seconds: 9999, item: { ...pdf, position: 3 } });

    const data = await summary('2026-03-04');
    expect(data.week[0]).toEqual({ day: '2026-03-02', seconds: 90 });
    expect(data.week[1].seconds).toBe(120); // one report cannot claim hours
    expect(data.week).toHaveLength(7);
    expect(data.streak).toBe(3);
    expect(data.items).toEqual([expect.objectContaining({ id: 'pdf_1', position: 3, furthest: 7, total: 20 })]);
    expect((await summary('2026-03-06')).streak).toBe(0);
  });

  test('is private and refuses bad input', async () => {
    expect((await summary('2026-03-04', 'bob')).items).toEqual([]);
    expect((await request(app).post('/api/activity').send({ day: '2026-03-04' })).status).toBe(401);
    expect((await send({ day: 'today', seconds: 5 })).status).toBe(400);
    expect((await send({ day: '2026-03-04', seconds: -5 })).status).toBe(400);
    expect((await send({ day: '2026-03-04', item: { id: { $gt: '' }, kind: 'material', title: 'x' } })).status).toBe(400);
  });
});

test('a student can export and delete their own data, and nobody else loses anything', async () => {
  const bcrypt = require('bcryptjs');
  const carol = await User.create({ _id: 'carol', fullName: 'Carol', email: 'carol@example.com', passwordHash: await bcrypt.hash('carols-password', 4) });
  tokens.carol = signToken(carol);
  for (const who of ['carol', 'bob']) {
    await request(app).post('/api/pipeline/notes').set(as(who)).send({ title: 'Paging', content: `${who}'s note` });
    await request(app).post('/api/activity').set(as(who)).send({ day: '2026-04-01', seconds: 30 });
  }
  const exported = await request(app).get('/api/account/export').set(as('carol'));
  expect(exported.body.notes.map(note => note.content)).toEqual(["carol's note"]);
  expect(exported.body.studyDays).toHaveLength(1);
  expect(JSON.stringify(exported.body)).not.toContain('passwordHash');

  expect((await request(app).delete('/api/account/study-data').set(as('carol'))).status).toBe(200);
  expect((await request(app).get('/api/account/export').set(as('carol'))).body).toMatchObject({ notes: [], studyDays: [] });
  expect((await request(app).get('/api/account/export').set(as('bob'))).body.notes).toHaveLength(1);

  expect((await request(app).delete('/api/account').set(as('carol')).send({ password: 'wrong' })).status).toBe(400);
  expect((await request(app).delete('/api/account').set(as('carol')).send({ password: 'carols-password' })).status).toBe(200);
  expect((await request(app).get('/api/account/export').set(as('carol'))).status).toBe(401);
});

describe('admin console', () => {
  const pdf = Buffer.from('%PDF-1.4 a small test file');
  const send = (who, file = pdf) => request(app).post('/api/admin/pdfs').set(as(who)).field({ title: 'Deadlocks', subject: 'Admin Subject', semester: '4', unit: '2', pages: '3' }).attach('pdf', file, 'deadlocks.pdf');
  beforeAll(() => { process.env.ADMIN_EMAILS = 'alice@example.com'; });
  afterAll(() => { delete process.env.ADMIN_EMAILS; });

  test('is closed to students and visitors', async () => {
    for (const [method, path] of [['get', 'analytics'], ['get', 'content'], ['patch', 'content'], ['post', 'pdfs'], ['get', 'videos/check'], ['post', 'videos'], ['get', 'users'], ['patch', 'users/alice'], ['delete', 'users/alice']]) {
      expect((await request(app)[method](`/api/admin/${path}`).set(as('bob'))).status).toBe(403);
      expect((await request(app)[method](`/api/admin/${path}`)).status).toBe(401);
    }
  });

  test('an uploaded PDF reaches students until it is hidden, and is not added twice', async () => {
    const listed = async () => (await request(app).get('/api/pipeline/studypes/subjects').set(as('bob'))).body;
    const added = await send('alice');
    expect(added.body.data.title).toBe('Admin Subject - Unit 2: Deadlocks');
    expect((await send('alice')).status).toBe(409);
    expect((await send('alice', Buffer.from('<html>'))).status).toBe(400);
    expect(JSON.stringify(await listed())).toContain('Deadlocks');
    const items = [{ id: added.body.data.id, kind: 'material' }];
    await request(app).patch('/api/admin/content').set(as('alice')).send({ items, hidden: true });
    expect(JSON.stringify(await listed())).not.toContain('Deadlocks');
    const hidden = await request(app).get('/api/admin/content').query({ status: 'hidden', search: 'deadlocks' }).set(as('alice'));
    expect(hidden.body.data.items).toHaveLength(1);
    expect((await request(app).get('/api/admin/analytics').set(as('alice'))).body.data.totals.users).toBeGreaterThan(1);
  });

  test('only YouTube links are accepted', async () => {
    for (const link of ['http://127.0.0.1:27017/?list=PLabcdefghijkl', 'https://youtube.com.example.com/watch?v=abcdefghijk', 'nonsense']) {
      expect((await request(app).get('/api/admin/videos/check').query({ link }).set(as('alice'))).status).toBe(400);
    }
  });

  test('a banned student is signed out, a deleted one is gone, and admins are safe', async () => {
    const dave = await User.create({ _id: 'dave', fullName: 'Dave', email: 'dave@example.com', passwordHash: 'unused' });
    tokens.dave = signToken(dave);
    const setBan = (id, banned) => request(app).patch(`/api/admin/users/${id}`).set(as('alice')).send({ banned });
    await setBan('dave', true);
    expect((await request(app).get('/api/auth/me').set(as('dave'))).status).toBe(401);
    await setBan('dave', false);
    expect((await request(app).get('/api/auth/me').set(as('dave'))).body.user.isAdmin).toBe(false);
    expect((await setBan('alice', true)).status).toBe(400);
    expect((await request(app).delete('/api/admin/users/dave').set(as('alice'))).status).toBe(200);
    expect((await request(app).get('/api/admin/users').query({ search: 'dave' }).set(as('alice'))).body.data.total).toBe(0);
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
    ['get', '/api/roadmap'],
    ['put', '/api/roadmap'],
    ['post', '/api/pipeline/workspace/chat'],
    ['get', '/api/pipeline/saved-materials/user/alice'],
    ['get', '/api/notes/user/alice'],
    ['get', '/api/highlights/pdf/x'],
    ['post', '/api/meetings']
  ])('%s %s needs a token', async (method, url) => {
    expect((await request(app)[method](url)).status).toBe(401);
  });

  test('a made-up token is rejected', async () => {
    const res = await request(app).get('/api/roadmap').set('Authorization', 'Bearer nonsense');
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

describe('quizzes made by a student', () => {
  const { Readable } = require('stream');
  const mcq = { id: 'q1', type: 'single-choice', question: 'Which policy can starve long jobs?', options: ['FCFS', 'SJF', 'RR', 'FIFO'], correctAnswer: 'SJF', explanation: 'Short jobs go first.', marks: 1, difficulty: 'easy', topics: ['SJF'], source: { pdfId: 'm2', fileId: 'f', title: 'Lecture 2', page: 4 } };
  const written = { id: 'q2', type: 'essay', question: 'What is a page fault, in your own words?', options: [], correctAnswer: 'The page is not in memory, so the OS loads it.', explanation: '', marks: 2, difficulty: 'easy', topics: ['Paging'], rubric: [{ name: 'Not in memory', expected: 'The page is not in memory', marks: 1 }, { name: 'Loaded', expected: 'The OS loads it', marks: 1 }] };
  const reply = (...events) => jest.spyOn(ragClient, 'makeQuiz').mockResolvedValue(Readable.from([events.map(event => JSON.stringify(event)).join('\n') + '\n']));
  const make = (body) => request(app).post('/api/quizzes/generate').set(as('alice')).buffer(true).parse((res, done) => { let text = ''; res.on('data', part => { text += part; }); res.on('end', () => done(null, text)); }).send({ course: 'OS', units: [1], subject: 'Operating Systems', level: 'easy', mcq: 1, written: 1, ...body });
  const lastEvent = (res) => JSON.parse(res.body.trim().split('\n').pop());
  afterEach(() => jest.restoreAllMocks());

  test('is saved for them alone, keeps its answers hidden, and is marked by the scheme', async () => {
    const asked = reply({ type: 'progress', done: 2, total: 2 }, { type: 'done', questions: [mcq, written], requested: 2 });
    const { quizId } = lastEvent(await make());
    expect(asked.mock.calls[0][0]).toMatchObject({ course: 'OS', units: [1], level: 'easy', mcq: 1, written: 1 });

    for (const path of [`/api/quizzes/${quizId}`, `/api/quizzes/${quizId}/questions`]) {
      const mine = await request(app).get(path).set(as('alice'));
      expect(mine.status).toBe(200);
      expect(JSON.stringify(mine.body)).not.toMatch(/correctAnswer|rubric|explanation|Short jobs/);
      expect((await request(app).get(path).set(as('bob'))).status).toBe(404);
    }
    const titles = async (who) => (await request(app).get('/api/quizzes').set(as(who))).body.data.map(item => item._id);
    expect(await titles('alice')).toContain(quizId);
    expect(await titles('bob')).not.toContain(quizId);
    expect((await request(app).post(`/api/quizzes/${quizId}/submit`).set(as('bob')).send({ answers: {} })).status).toBe(404);

    const sent = await request(app).post(`/api/quizzes/${quizId}/submit`).set(as('alice')).send({ answers: { q1: 'SJF', q2: 'The page is not in memory' }, timeSpent: 9 });
    expect(sent.body.data).toMatchObject({ status: 'needs-review', score: 1 });
    const path = `/api/quizzes/attempts/${sent.body.data.attemptId}`;
    expect((await request(app).get(path).set(as('bob'))).status).toBe(404);
    expect((await request(app).post(`${path}/mark`).set(as('bob'))).status).toBe(404);

    const marker = jest.spyOn(ragClient, 'markAnswer').mockResolvedValue({ points: [{ name: 'Not in memory', status: 'full', marks: 1, maxMarks: 1, comment: 'Right' }, { name: 'Loaded', status: 'missing', marks: 0, maxMarks: 1, comment: 'Say what the OS does' }], marks: 1, feedback: 'Revise loading.', confidence: 'high' });
    const [marked] = await Promise.all([1, 2].map(() => request(app).post(`${path}/mark`).set(as('alice'))));
    expect(marker).toHaveBeenCalledTimes(1);
    expect(marked.body.data).toMatchObject({ status: 'graded', score: 2, totalMarks: 3, percentage: 67 });
    const saved = (await request(app).get(path).set(as('alice'))).body.data;
    expect(saved.results[1]).toMatchObject({ marks: 1, feedback: 'Revise loading.', correctAnswer: written.correctAnswer });
    expect(saved.results[0].source.page).toBe(4);
  });

  test('needs one source, a level and at least one question', async () => {
    const asked = reply({ type: 'error', message: 'x' });
    for (const body of [{ course: null }, { pdfId: 'm2' }, { level: 'extreme' }, { level: 'toString' }, { mcq: 0, written: 0 }, { mcq: 500 }, { units: ['1'] }, { course: null, pdfId: 'm2', firstPage: 9, lastPage: 3 }]) {
      expect((await make(body)).status).toBe(400);
    }
    expect(asked).not.toHaveBeenCalled();
    expect(lastEvent(await make())).toEqual({ type: 'error', message: 'x' });
  });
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
    expect(mine.body.data.filter(attempt => attempt.quizId._id === quiz.id)).toHaveLength(1);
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
});

describe('roadmap', () => {
  const save = (who, body) => request(app).put('/api/roadmap').set(as(who)).send(body);
  const choice = { course: 'X1', goal: 'understand', hoursPerWeek: 4, ratings: { 1: 2, 2: 0 } };

  beforeAll(async () => {
    const file = (id, unit, pages, extra) => ({ _id: id, title: `Graphs & Trees - Unit ${unit}: Lecture ${id.slice(1)}`, subject: 'Graphs and Trees', unit, pages, gridfs_id: 'f', ...extra });
    await pipelineDB.db.collection('pes_materials').insertMany([
      file('g10', 1, 24), file('g2', 1, 24), file('g3', 2, 48), file('g4', 2, 48, { hidden: true }), file('g5', null, 48)
    ]);
    jest.spyOn(ragClient, 'curriculum').mockResolvedValue({
      courses: [{ code: 'X1', name: 'Graphs & Trees', short: 'GT', aliases: [], units: [{ unit: 1, title: 'Basics' }, { unit: 2, title: 'Search' }] }]
    });
  });

  test('uses the real lectures, pages, hours and ratings', async () => {
    expect((await request(app).get('/api/roadmap').set(as('alice'))).status).toBe(404);
    const { body: { data } } = await save('alice', choice);
    expect(data.units.map(({ title, state, hours, week, source }) => ({ title, state, hours, week, source }))).toEqual([
      // 48 pages at 2.5 minutes and an hour of practice is 3 hours, and 70% of that for a known unit
      { title: 'Basics', state: 'now', hours: 2.1, week: [1, 1], source: 'rating' },
      { title: 'Search', state: 'later', hours: 3, week: [1, 2], source: 'rating' }
    ]);
    expect(data.units[0].lectures.map(({ title }) => title)).toEqual(['Lecture 2', 'Lecture 10']);
    expect((await request(app).get('/api/roadmap').set(as('bob'))).status).toBe(404);
  });

  test('choices are checked', async () => {
    for (const wrong of [{ goal: 'x' }, { hoursPerWeek: 0 }, { hoursPerWeek: '5' }, { course: 'nope' }, { deadline: 'soon' }, { deadline: '2020-01-01' }, { units: 'all' }]) {
      expect((await save('alice', { ...choice, ...wrong })).status).toBe(400);
    }
  });

  test('a date that is too close is reported with the hours needed', async () => {
    const deadline = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    const { body: { data } } = await save('alice', { ...choice, hoursPerWeek: 2, deadline });
    expect(data.isOnTime).toBe(false);
    expect(data.hoursPerWeekNeeded).toBeGreaterThanOrEqual(5);
  });

  test('quiz results replace the rating and bring a weak unit back', async () => {
    const mark = (ids, isDone) => request(app).patch('/api/roadmap/lectures').set(as('alice')).send({ ids, isDone });
    await save('alice', choice);
    let plan = (await mark(['g2', 'g10'], true)).body.data;
    expect(plan.units.map(({ state }) => state)).toEqual(['done', 'now']);

    const asked = (id, pdfId, topic) => question(id, { type: 'single-choice', options: ['a', 'b'], correctAnswer: 'a', topics: [topic], source: { pdfId, fileId: 'f', title: 'L', page: 7 } });
    const made = await Quiz.create({
      title: 'Check', description: 'Check', subject: 'Graphs', category: 'Made for you', difficulty: 'Intermediate', totalQuestions: 4, maxMarks: 8,
      duration: 10, passingMarks: 3, maxAttempts: 9, isPrivate: true, createdBy: 'alice',
      questions: [asked('q1', 'g2', 'Cycles'), asked('q2', 'g10', 'Paths'), asked('q3', 'g3', 'BFS'), asked('q4', 'g3', 'DFS')]
    });
    await request(app).post(`/api/quizzes/${made.id}/submit`).set(as('alice')).send({ answers: { q1: 'b', q2: 'b', q3: 'a', q4: 'a' } });
    plan = (await request(app).get('/api/roadmap').set(as('alice'))).body.data;
    expect(plan.units[0]).toMatchObject({ state: 'now', needsReview: true, known: 0, source: 'quiz', hours: 1 });
    expect(plan.units[0].weak).toContainEqual({ topic: 'Cycles', pdfId: 'g2', page: 7 });
    expect(plan.units[1]).toMatchObject({ state: 'later', known: 100, hours: 1.2 });
  });

  test('reading a lecture to the end finishes it, unless the student says otherwise', async () => {
    const lectures = async () => (await request(app).get('/api/roadmap').set(as('alice'))).body.data.units[1].lectures.map(({ isDone }) => isDone);
    const day = new Date().toISOString().slice(0, 10);
    await request(app).post('/api/activity').set(as('alice')).send({ day, seconds: 60, item: { id: 'g3', kind: 'material', title: 'L', position: 46, total: 48 } });
    expect(await lectures()).toEqual([true]);
    await request(app).patch('/api/roadmap/lectures').set(as('alice')).send({ ids: ['g3'], isDone: false });
    expect(await lectures()).toEqual([false]);
    expect((await request(app).patch('/api/roadmap/lectures').set(as('alice')).send({ ids: ['m2'], isDone: true })).status).toBe(400);
  });
});

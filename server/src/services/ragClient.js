const axios = require('axios');
const { ragServiceUrl } = require('../config/env');
const { AppError } = require('../middleware/errorHandler');

const client = axios.create({ baseURL: ragServiceUrl });

// Problems the student can act on keep their meaning; anything else is a 502
const PASSED_ON = { 404: 404, 409: 409, 422: 400 };

/** Error bodies arrive as a stream when the request asked for one. */
const readBody = async (data) => {
  if (typeof data?.pipe !== 'function') return data;
  let text = '';
  for await (const chunk of data) text += chunk;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

// All AI work goes through the Python service in /rag. User text travels as JSON, never as code.
const call = async (method, url, options) => {
  try {
    const response = await client.request({ method, url, ...options });
    return response.data;
  } catch (error) {
    if (error.response) {
      const { status } = error.response;
      const detail = (await readBody(error.response.data))?.detail;
      throw new AppError(
        typeof detail === 'string' ? detail : 'The AI service could not process this request',
        PASSED_ON[status] || 502
      );
    }
    if (error.code === 'ECONNABORTED') throw new AppError('The AI service took too long to answer', 504);
    throw new AppError('The AI service is not running', 503);
  }
};

module.exports = {
  health: () => call('get', '/health', { timeout: 5000 }),
  curriculum: () => call('get', '/curriculum', { timeout: 5000 }),
  interviewQuestions: (data) => call('post', '/interview/questions', { data, timeout: 120000 }),
  roadmap: (data) => call('post', '/roadmap', { data, timeout: 600000 }),
  openDocument: (pdfId) => call('post', '/documents/open', { data: { pdf_id: pdfId }, timeout: 60000 }),
  openCourse: (code) => call('post', `/courses/${encodeURIComponent(code)}/open`, { timeout: 120000 }),
  makeQuiz: (data, signal) => call('post', '/quiz', { data, signal, timeout: 900000, responseType: 'stream' }),
  markAnswer: (data) => call('post', '/quiz/mark', { data, timeout: 150000 }),
  chat: (data, signal) => call('post', '/chat', { data, signal, timeout: 180000, responseType: 'stream' })
};

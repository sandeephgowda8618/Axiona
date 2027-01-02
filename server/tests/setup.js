// Each run uses its own throwaway databases, dropped afterwards.
const base = (process.env.MONGODB_TEST_URI || 'mongodb://127.0.0.1:27017').replace(/\/$/, '');
const suffix = `${process.pid}_${Date.now()}`;

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-only-secret-that-is-long-enough-1234';
process.env.MONGODB_URI = `${base}/axiona_test_${suffix}`;
process.env.PIPELINE_MONGODB_URI = `${base}/axiona_test_content_${suffix}`;
process.env.RAG_SERVICE_URL = 'http://127.0.0.1:1'; // nothing listens here

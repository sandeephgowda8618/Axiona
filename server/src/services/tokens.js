const jwt = require('jsonwebtoken');
const { jwtSecret, jwtExpiresIn } = require('../config/env');

const ALGORITHM = 'HS256';

const signToken = (user) =>
  jwt.sign({ version: user.tokenVersion || 0 }, jwtSecret, {
    subject: String(user._id), algorithm: ALGORITHM, expiresIn: jwtExpiresIn
  });

const verifyToken = (token) => jwt.verify(token, jwtSecret, { algorithms: [ALGORITHM] });

module.exports = { signToken, verifyToken };

const express = require('express');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const { User } = require('../models/User');
const { AppError } = require('../middleware/errorHandler');
const { protect, isAdminEmail } = require('../middleware/auth');
const { signToken } = require('../services/tokens');

const router = express.Router();
const HASH_ROUNDS = 12;
// Compared against when the email is unknown, so both failures take the same time.
const UNKNOWN_USER_HASH = bcrypt.hashSync('no such user', HASH_ROUNDS);

// Slows down password guessing
const attemptLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  message: { success: false, error: 'Too many attempts, please try again in 15 minutes' }
});

const publicUser = (user) => ({
  id: user._id,
  fullName: user.fullName,
  email: user.email,
  isAdmin: isAdminEmail(user.email),
  avatarUrl: user.avatarUrl,
  preferences: user.preferences,
  currentRoadmapId: user.currentRoadmapId,
  createdAt: user.createdAt
});

const requireText = (value, label) => {
  if (typeof value !== 'string' || !value.trim()) throw new AppError(`${label} is required`, 400);
  return value;
};

const requireNewPassword = (value) => {
  requireText(value, 'Password');
  if (value.length < 8) throw new AppError('Password must be at least 8 characters', 400);
  // bcrypt silently ignores everything after 72 bytes
  if (Buffer.byteLength(value) > 72) throw new AppError('Password must be at most 72 bytes', 400);
  return value;
};

// POST /api/auth/register
router.post('/register', attemptLimiter, async (req, res) => {
  const fullName = requireText(req.body.fullName, 'Full name').trim();
  const email = requireText(req.body.email, 'Email').trim().toLowerCase();
  const password = requireNewPassword(req.body.password);

  if (await User.exists({ email })) throw new AppError('An account with this email already exists', 409);

  const user = await User.create({ fullName, email, passwordHash: await bcrypt.hash(password, HASH_ROUNDS) });
  res.status(201).json({ success: true, token: signToken(user), user: publicUser(user) });
});

// POST /api/auth/login
router.post('/login', attemptLimiter, async (req, res) => {
  const email = requireText(req.body.email, 'Email').trim().toLowerCase();
  const password = requireText(req.body.password, 'Password');

  const user = await User.findOne({ email }).select('+passwordHash');
  const matches = await bcrypt.compare(password, user?.passwordHash || UNKNOWN_USER_HASH);
  if (!user || !matches) throw new AppError('Incorrect email or password', 401);

  if (user.banned) throw new AppError('This account is banned', 403);
  res.json({ success: true, token: signToken(user), user: publicUser(user) });
});

// GET /api/auth/me
router.get('/me', protect, async (req, res) => {
  res.json({ success: true, user: publicUser(await User.findById(req.user._id)) });
});

// PUT /api/auth/password: signs out every other session and returns a fresh token
router.put('/password', attemptLimiter, protect, async (req, res) => {
  const currentPassword = requireText(req.body.currentPassword, 'Current password');
  const newPassword = requireNewPassword(req.body.newPassword);

  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
    throw new AppError('Current password is incorrect', 400);
  }
  user.passwordHash = await bcrypt.hash(newPassword, HASH_ROUNDS);
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();
  res.json({ success: true, token: signToken(user) });
});

module.exports = router;

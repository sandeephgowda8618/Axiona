const { User } = require('../models/User');
const { verifyToken } = require('../services/tokens');
const { AppError } = require('./errorHandler');

const bearerToken = (req) => {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  return scheme === 'Bearer' && token ? token : null;
};

// Resolves the signed-in user, or throws if the token is invalid, expired or revoked.
const authenticate = async (token) => {
  const { sub, version } = verifyToken(token);
  const user = await User.findById(sub).select('email fullName tokenVersion banned').lean();
  if (!user || (user.tokenVersion || 0) !== version) throw new Error('Token revoked');
  if (user.banned) throw new Error('Account banned');
  return { _id: user._id, userId: user._id, email: user.email, fullName: user.fullName };
};

// Requires a valid token.
const protect = async (req, res, next) => {
  const token = bearerToken(req);
  if (!token) return next(new AppError('Not authorized, no token provided', 401));
  try {
    req.user = await authenticate(token);
  } catch (error) {
    return next(new AppError('Not authorized, invalid or expired token', 401));
  }
  next();
};

// Attaches the user when a valid token is present, otherwise continues anonymously.
const optionalAuth = async (req, res, next) => {
  const token = bearerToken(req);
  if (token) {
    try {
      req.user = await authenticate(token);
    } catch (error) {
      req.user = undefined;
    }
  }
  next();
};

// Run after `protect`. Any userId the client sends must be its own, and handlers
// that read userId from the body or query always see the verified one.
const requireSelf = (req, res, next) => {
  const claimed = [req.params.userId, req.query.userId, req.body?.userId];
  if (claimed.some(id => id !== undefined && id !== null && id !== req.user.userId)) {
    return next(new AppError('You can only access your own data', 403));
  }
  req.query.userId = req.user.userId;
  if (req.body && typeof req.body === 'object') req.body.userId = req.user.userId;
  next();
};

const isAdminEmail = (email) =>
  !!email && (process.env.ADMIN_EMAILS || '').split(',').map(entry => entry.trim().toLowerCase()).includes(email.toLowerCase());

const adminOnly = (req, res, next) => {
  if (!isAdminEmail(req.user?.email)) {
    return next(new AppError('Access denied, admin privileges required', 403));
  }
  next();
};

module.exports = { authenticate, protect, optionalAuth, requireSelf, adminOnly, isAdminEmail };

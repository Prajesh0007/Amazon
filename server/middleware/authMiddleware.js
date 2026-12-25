const User = require('../models/User');
const AppError = require('../utils/AppError');
const { verifyAccessToken } = require('../utils/tokens');

/**
 * Checks the access token and loads the person from the database, so a changed role,
 * a suspended account or a new password takes effect on the very next request.
 */
const protect = async (req, res, next) => {
  const header = req.get('authorization') || '';
  if (!header.startsWith('Bearer ')) throw new AppError(401, 'Sign in to continue.');

  let claims;
  try {
    claims = verifyAccessToken(header.slice(7));
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(401, 'Your session has ended. Sign in again.');
  }

  const user = await User.findById(claims.sub);
  if (!user || user.status !== 'active' || (user.tokenVersion || 0) !== claims.tv) {
    throw new AppError(401, 'Your session has ended. Sign in again.');
  }
  // Admins use their powers in many places, so this is asked here, once for all of them. Under /api/auth they can set it up.
  if (user.role === 'admin' && !user.twoStepAt && req.baseUrl !== '/api/auth') throw new AppError(403, 'Set up your sign-in code first. Open the admin desk to do it.');
  req.user = user;
  next();
};

/** 401 means "we do not know who you are"; 403 means "we do, and this is not for your role". */
const requireRole = (...roles) => (req, res, next) => {
  if (roles.includes(req.user?.role)) return next();
  return next(new AppError(403, 'Your account does not have access to this.'));
};

module.exports = { protect, requireRole, admin: requireRole('admin') };

import { Router } from 'express';
import { User } from '../models/User.js';
import { env } from '../config/env.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { loginSchema } from '../validators/auth.js';
import { getAuthCookieOptions, signAuthToken } from '../utils/jwt.js';
import { AppError, asyncHandler } from '../utils/errors.js';

const router = Router();

// No public signup or role-selection endpoint exists by design.
// Accounts are provisioned exclusively by an admin via POST /api/users.

router.post(
  '/login',
  validate({ body: loginSchema }),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;

    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user) {
      throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
    }

    if (!user.isActive) {
      throw new AppError(
        403,
        'Your account has been deactivated. Contact an administrator.',
        'ACCOUNT_DEACTIVATED'
      );
    }

    const passwordMatches = await user.comparePassword(password);
    if (!passwordMatches) {
      throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
    }

    user.lastLoginAt = new Date();
    await user.save();

    const token = signAuthToken(user);
    res.cookie(env.COOKIE_NAME, token, getAuthCookieOptions());

    res.json({ user: user.toJSON() });
  })
);

router.post('/logout', (_req, res) => {
  res.clearCookie(env.COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    path: '/',
  });
  res.json({ message: 'Logged out successfully' });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user.toJSON() });
});

export default router;

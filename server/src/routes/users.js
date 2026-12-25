import { Router } from 'express';
import { User } from '../models/User.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParamSchema } from '../validators/common.js';
import {
  createUserSchema,
  listUsersQuerySchema,
  updateUserSchema,
} from '../validators/auth.js';
import { AppError, asyncHandler } from '../utils/errors.js';

const router = Router();

// Every user management endpoint is strictly admin-only (enforced server-side)
router.use(requireAuth, requireRole('admin'));

router.get(
  '/',
  validate({ query: listUsersQuerySchema }),
  asyncHandler(async (req, res) => {
    const { search, role } = req.validated.query;
    const filter = {};

    if (role) {
      filter.role = role;
    }

    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter.$or = [{ name: regex }, { email: regex }];
    }

    const users = await User.find(filter).sort({ createdAt: -1 });
    res.json({ users: users.map((u) => u.toJSON()) });
  })
);

router.post(
  '/',
  validate({ body: createUserSchema }),
  asyncHandler(async (req, res) => {
    const { name, email, password, role, isActive } = req.body;

    const existing = await User.findOne({ email });
    if (existing) {
      throw new AppError(409, 'A user with this email already exists', 'DUPLICATE_EMAIL');
    }

    const passwordHash = await User.hashPassword(password);
    const user = await User.create({
      name,
      email,
      passwordHash,
      role,
      isActive: isActive ?? true,
    });

    res.status(201).json({ user: user.toJSON() });
  })
);

router.patch(
  '/:id',
  validate({ params: idParamSchema, body: updateUserSchema }),
  asyncHandler(async (req, res) => {
    const { id } = req.validated.params;
    const updates = req.body;

    const user = await User.findById(id);
    if (!user) {
      throw new AppError(404, 'User not found', 'USER_NOT_FOUND');
    }

    const isSelf = user._id.equals(req.user._id);
    if (isSelf && updates.role && updates.role !== 'admin') {
      throw new AppError(400, 'You cannot remove your own admin role', 'SELF_DEMOTION');
    }
    if (isSelf && updates.isActive === false) {
      throw new AppError(400, 'You cannot deactivate your own account', 'SELF_DEACTIVATION');
    }

    if (updates.name !== undefined) user.name = updates.name;
    if (updates.email !== undefined) user.email = updates.email;
    if (updates.role !== undefined) user.role = updates.role;
    if (updates.isActive !== undefined) user.isActive = updates.isActive;
    if (updates.password !== undefined) {
      user.passwordHash = await User.hashPassword(updates.password);
    }

    await user.save();
    res.json({ user: user.toJSON() });
  })
);

router.delete(
  '/:id',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const { id } = req.validated.params;

    if (req.user._id.toString() === id) {
      throw new AppError(400, 'You cannot delete your own account', 'SELF_DELETE');
    }

    const user = await User.findByIdAndDelete(id);
    if (!user) {
      throw new AppError(404, 'User not found', 'USER_NOT_FOUND');
    }

    res.json({ message: 'User deleted', id });
  })
);

export default router;

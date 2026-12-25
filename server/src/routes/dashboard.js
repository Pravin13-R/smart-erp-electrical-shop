import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/errors.js';
import { getDashboardMetrics } from '../services/analytics.js';

const router = Router();

// All authenticated roles can view the dashboard summary; detailed PO/AI actions remain gated
router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (_req, res) => {
    const metrics = await getDashboardMetrics();
    res.json(metrics);
  })
);

export default router;

import { Router } from 'express';
import { StockMovement } from '../models/StockMovement.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { listMovementsQuerySchema } from '../validators/product.js';
import { asyncHandler } from '../utils/errors.js';

const router = Router();

// All authenticated roles can view stock movement history
router.use(requireAuth);

router.get(
  '/',
  validate({ query: listMovementsQuerySchema }),
  asyncHandler(async (req, res) => {
    const { productId, type, limit } = req.validated.query;
    const filter = {};

    if (productId) {
      filter.product = productId;
    }
    if (type) {
      filter.type = type;
    }

    const movements = await StockMovement.find(filter)
      .populate('performedBy', 'name email role')
      .sort({ createdAt: -1 })
      .limit(limit);

    res.json({
      movements: movements.map((m) => m.toJSON()),
    });
  })
);

export default router;

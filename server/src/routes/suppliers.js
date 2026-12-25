import { Router } from 'express';
import { Supplier } from '../models/Supplier.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParamSchema } from '../validators/common.js';
import {
  createSupplierSchema,
  listSuppliersQuerySchema,
  updateSupplierSchema,
} from '../validators/purchase.js';
import { AppError, asyncHandler } from '../utils/errors.js';

const router = Router();

// Strictly admin & manager only
router.use(requireAuth, requireRole('admin', 'manager'));

router.get(
  '/',
  validate({ query: listSuppliersQuerySchema }),
  asyncHandler(async (req, res) => {
    const { search, includeInactive } = req.validated.query;
    const filter = {};
    if (includeInactive !== 'true') {
      filter.isActive = true;
    }
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter.$or = [{ name: regex }, { contactPerson: regex }, { phone: regex }, { email: regex }];
    }

    const suppliers = await Supplier.find(filter).sort({ name: 1 });
    res.json({ suppliers: suppliers.map((s) => s.toJSON()) });
  })
);

router.post(
  '/',
  validate({ body: createSupplierSchema }),
  asyncHandler(async (req, res) => {
    const supplier = await Supplier.create(req.body);
    res.status(201).json({ supplier: supplier.toJSON() });
  })
);

router.patch(
  '/:id',
  validate({ params: idParamSchema, body: updateSupplierSchema }),
  asyncHandler(async (req, res) => {
    const supplier = await Supplier.findByIdAndUpdate(
      req.validated.params.id,
      { $set: req.body },
      { new: true, runValidators: true }
    );
    if (!supplier) {
      throw new AppError(404, 'Supplier not found', 'SUPPLIER_NOT_FOUND');
    }
    res.json({ supplier: supplier.toJSON() });
  })
);

router.delete(
  '/:id',
  requireRole('admin'),
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const supplier = await Supplier.findByIdAndUpdate(
      req.validated.params.id,
      { $set: { isActive: false } },
      { new: true }
    );
    if (!supplier) {
      throw new AppError(404, 'Supplier not found', 'SUPPLIER_NOT_FOUND');
    }
    res.json({ message: 'Supplier deactivated', id: supplier._id.toString() });
  })
);

export default router;

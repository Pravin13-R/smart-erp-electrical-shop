import { Router } from 'express';
import { Product, PRODUCT_CATEGORIES } from '../models/Product.js';
import { StockMovement } from '../models/StockMovement.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParamSchema } from '../validators/common.js';
import {
  adjustStockSchema,
  createProductSchema,
  listProductsQuerySchema,
  updateProductSchema,
} from '../validators/product.js';
import { AppError, asyncHandler } from '../utils/errors.js';

const router = Router();

// All product endpoints require authentication
router.use(requireAuth);

// Metadata endpoint for categories dropdown
router.get('/meta/categories', (_req, res) => {
  res.json({ categories: PRODUCT_CATEGORIES });
});

// Low-stock alert summary (all authenticated roles)
router.get(
  '/alerts/low-stock',
  asyncHandler(async (_req, res) => {
    const products = await Product.find({
      isActive: true,
      $expr: { $lte: ['$quantity', '$minStock'] },
    }).sort({ quantity: 1, name: 1 });

    res.json({
      count: products.length,
      products: products.map((p) => p.toJSON()),
    });
  })
);

// List/search products (admin, manager, staff)
router.get(
  '/',
  validate({ query: listProductsQuerySchema }),
  asyncHandler(async (req, res) => {
    const { search, category, lowStock, includeInactive } = req.validated.query;
    const filter = {};

    if (includeInactive !== 'true' || req.user.role === 'staff') {
      filter.isActive = true;
    }

    if (category) {
      filter.category = category;
    }

    if (lowStock === 'true') {
      filter.$expr = { $lte: ['$quantity', '$minStock'] };
    }

    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter.$or = [{ name: regex }, { sku: regex }, { brand: regex }];
    }

    const products = await Product.find(filter).sort({ name: 1 });

    // Server-computed summary across active catalog
    const allActive = await Product.find({ isActive: true }).select('quantity minStock price');
    const summary = {
      totalSkus: allActive.length,
      totalUnits: allActive.reduce((sum, p) => sum + p.quantity, 0),
      lowStockCount: allActive.filter((p) => p.quantity <= p.minStock).length,
      outOfStockCount: allActive.filter((p) => p.quantity === 0).length,
      inventoryValue: Number(
        allActive.reduce((sum, p) => sum + p.quantity * p.price, 0).toFixed(2)
      ),
    };

    res.json({
      products: products.map((p) => p.toJSON()),
      summary,
    });
  })
);

// Get single product (admin, manager, staff)
router.get(
  '/:id',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const product = await Product.findById(req.validated.params.id);
    if (!product) {
      throw new AppError(404, 'Product not found', 'PRODUCT_NOT_FOUND');
    }
    res.json({ product: product.toJSON() });
  })
);

// Create product (admin, manager only)
router.post(
  '/',
  requireRole('admin', 'manager'),
  validate({ body: createProductSchema }),
  asyncHandler(async (req, res) => {
    const data = req.body;
    const price = Number(data.price.toFixed(2));

    const existing = await Product.findOne({ sku: data.sku });
    if (existing) {
      throw new AppError(409, `A product with SKU "${data.sku}" already exists`, 'DUPLICATE_SKU');
    }

    const product = await Product.create({
      ...data,
      price,
      createdBy: req.user._id,
      updatedBy: req.user._id,
    });

    if (product.quantity > 0) {
      await StockMovement.create({
        product: product._id,
        productSku: product.sku,
        productName: product.name,
        type: 'opening_stock',
        changeQty: product.quantity,
        previousQty: 0,
        newQty: product.quantity,
        referenceType: 'Product',
        referenceId: product._id,
        note: 'Initial opening stock',
        performedBy: req.user._id,
      });
    }

    res.status(201).json({ product: product.toJSON() });
  })
);

// Update product metadata (admin, manager only; quantity cannot be edited directly here)
router.patch(
  '/:id',
  requireRole('admin', 'manager'),
  validate({ params: idParamSchema, body: updateProductSchema }),
  asyncHandler(async (req, res) => {
    const { id } = req.validated.params;
    const updates = { ...req.body };
    if (updates.price !== undefined) {
      updates.price = Number(updates.price.toFixed(2));
    }

    const product = await Product.findById(id);
    if (!product) {
      throw new AppError(404, 'Product not found', 'PRODUCT_NOT_FOUND');
    }

    if (updates.sku && updates.sku !== product.sku) {
      const conflict = await Product.findOne({ sku: updates.sku, _id: { $ne: id } });
      if (conflict) {
        throw new AppError(
          409,
          `A product with SKU "${updates.sku}" already exists`,
          'DUPLICATE_SKU'
        );
      }
    }

    Object.assign(product, updates);
    product.updatedBy = req.user._id;
    await product.save();

    res.json({ product: product.toJSON() });
  })
);

// Atomic stock adjustment (admin, manager only)
router.post(
  '/:id/adjust-stock',
  requireRole('admin', 'manager'),
  validate({ params: idParamSchema, body: adjustStockSchema }),
  asyncHandler(async (req, res) => {
    const { id } = req.validated.params;
    const { direction, amount, note } = req.body;
    const changeQty = direction === 'in' ? amount : -amount;

    const filter = { _id: id, isActive: true };
    if (direction === 'out') {
      // Atomic guard: guarantees stock never drops below zero even under concurrency
      filter.quantity = { $gte: amount };
    }

    const updated = await Product.findOneAndUpdate(
      filter,
      {
        $inc: { quantity: changeQty },
        $set: { updatedBy: req.user._id },
      },
      { new: true }
    );

    if (!updated) {
      const existing = await Product.findById(id);
      if (!existing) {
        throw new AppError(404, 'Product not found', 'PRODUCT_NOT_FOUND');
      }
      if (!existing.isActive) {
        throw new AppError(400, 'Cannot adjust stock of an inactive product', 'PRODUCT_INACTIVE');
      }
      throw new AppError(
        409,
        `Insufficient stock. Available: ${existing.quantity} ${existing.unit}, requested deduction: ${amount}`,
        'INSUFFICIENT_STOCK'
      );
    }

    const previousQty = updated.quantity - changeQty;
    const movement = await StockMovement.create({
      product: updated._id,
      productSku: updated.sku,
      productName: updated.name,
      type: direction === 'in' ? 'adjustment_in' : 'adjustment_out',
      changeQty,
      previousQty,
      newQty: updated.quantity,
      referenceType: 'Manual',
      referenceId: updated._id,
      note,
      performedBy: req.user._id,
    });

    res.json({
      product: updated.toJSON(),
      movement: movement.toJSON(),
    });
  })
);

// Deactivate product (admin only — preserves audit trail & future invoice links)
router.delete(
  '/:id',
  requireRole('admin'),
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const product = await Product.findById(req.validated.params.id);
    if (!product) {
      throw new AppError(404, 'Product not found', 'PRODUCT_NOT_FOUND');
    }

    product.isActive = false;
    product.updatedBy = req.user._id;
    await product.save();

    res.json({ message: 'Product deactivated', id: product._id.toString() });
  })
);

export default router;

import mongoose from 'mongoose';
import crypto from 'node:crypto';
import { Router } from 'express';
import { PurchaseOrder } from '../models/PurchaseOrder.js';
import { Supplier } from '../models/Supplier.js';
import { Product } from '../models/Product.js';
import { StockMovement } from '../models/StockMovement.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParamSchema } from '../validators/common.js';
import {
  createPurchaseOrderSchema,
  listPurchaseOrdersQuerySchema,
} from '../validators/purchase.js';
import { AppError, asyncHandler } from '../utils/errors.js';

const router = Router();

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

function generatePoNumber() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `PO-${y}${m}${d}-${suffix}`;
}

function isReplicaSetError(err) {
  const msg = String(err?.message || '');
  return (
    err?.code === 20 ||
    msg.includes('Transaction numbers are only allowed on a replica set member') ||
    msg.includes('replica set')
  );
}

const populatePo = (query) =>
  query
    .populate('supplier', 'name phone email contactPerson')
    .populate('createdBy', 'name email role')
    .populate('approvedBy', 'name email role')
    .populate('receivedBy', 'name email role');

// Strictly admin & manager only
router.use(requireAuth, requireRole('admin', 'manager'));

// List purchase orders
router.get(
  '/',
  validate({ query: listPurchaseOrdersQuerySchema }),
  asyncHandler(async (req, res) => {
    const { status, supplierId } = req.validated.query;
    const filter = {};
    if (status) filter.status = status;
    if (supplierId) filter.supplier = supplierId;

    const orders = await populatePo(PurchaseOrder.find(filter).sort({ createdAt: -1 }));
    res.json({ purchaseOrders: orders.map((o) => o.toJSON()) });
  })
);

// Get single PO
router.get(
  '/:id',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const order = await populatePo(PurchaseOrder.findById(req.validated.params.id));
    if (!order) {
      throw new AppError(404, 'Purchase order not found', 'PO_NOT_FOUND');
    }
    res.json({ purchaseOrder: order.toJSON() });
  })
);

// Create purchase order (always starts in `pending` status)
router.post(
  '/',
  validate({ body: createPurchaseOrderSchema }),
  asyncHandler(async (req, res) => {
    const { supplierId, items, expectedDate, notes } = req.body;

    const supplier = await Supplier.findById(supplierId);
    if (!supplier || !supplier.isActive) {
      throw new AppError(404, 'Active supplier not found', 'SUPPLIER_NOT_FOUND');
    }

    // Consolidate duplicate products in one PO
    const productIds = [...new Set(items.map((i) => i.productId))];
    const products = await Product.find({ _id: { $in: productIds } });
    const productMap = new Map(products.map((p) => [p._id.toString(), p]));

    const lineMap = new Map();
    for (const item of items) {
      const product = productMap.get(item.productId);
      if (!product) {
        throw new AppError(404, `Product ${item.productId} not found`, 'PRODUCT_NOT_FOUND');
      }
      const existing = lineMap.get(item.productId);
      const unitCost = round2(item.unitCost);
      if (existing) {
        existing.quantity += item.quantity;
        existing.unitCost = unitCost;
        existing.lineTotal = round2(existing.quantity * existing.unitCost);
      } else {
        lineMap.set(item.productId, {
          product: product._id,
          sku: product.sku,
          name: product.name,
          unit: product.unit,
          quantity: item.quantity,
          unitCost,
          lineTotal: round2(item.quantity * unitCost),
        });
      }
    }

    const poItems = [...lineMap.values()];
    const totalAmount = round2(poItems.reduce((sum, l) => sum + l.lineTotal, 0));

    let parsedExpectedDate = null;
    if (expectedDate) {
      const dt = new Date(expectedDate);
      if (!Number.isNaN(dt.getTime())) {
        parsedExpectedDate = dt;
      }
    }

    const order = await PurchaseOrder.create({
      poNumber: generatePoNumber(),
      supplier: supplier._id,
      items: poItems,
      totalAmount,
      status: 'pending',
      expectedDate: parsedExpectedDate,
      notes,
      createdBy: req.user._id,
    });

    const populated = await populatePo(PurchaseOrder.findById(order._id));
    res.status(201).json({ purchaseOrder: populated.toJSON() });
  })
);

// Approve purchase order: strictly `pending -> approved`
router.post(
  '/:id/approve',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const { id } = req.validated.params;

    const updated = await PurchaseOrder.findOneAndUpdate(
      { _id: id, status: 'pending' },
      {
        $set: {
          status: 'approved',
          approvedBy: req.user._id,
          approvedAt: new Date(),
        },
      },
      { new: true }
    );

    if (!updated) {
      const existing = await PurchaseOrder.findById(id);
      if (!existing) {
        throw new AppError(404, 'Purchase order not found', 'PO_NOT_FOUND');
      }
      throw new AppError(
        409,
        `Only pending purchase orders can be approved (current status: ${existing.status})`,
        'INVALID_PO_STATUS'
      );
    }

    const populated = await populatePo(PurchaseOrder.findById(updated._id));
    res.json({ purchaseOrder: populated.toJSON() });
  })
);

// Receive purchase order: strictly `approved -> received` inside a MongoDB transaction.
// Adds stock ONCE ONLY even under concurrent receive requests!
router.post(
  '/:id/receive',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const { id } = req.validated.params;
    const session = await mongoose.startSession();
    let receivedOrderId = null;

    try {
      await session.withTransaction(async () => {
        // Atomic state transition INSIDE the transaction prevents double receiving
        const order = await PurchaseOrder.findOneAndUpdate(
          { _id: id, status: 'approved' },
          {
            $set: {
              status: 'received',
              receivedBy: req.user._id,
              receivedAt: new Date(),
            },
          },
          { new: true, session }
        );

        if (!order) {
          const existing = await PurchaseOrder.findById(id).session(session);
          if (!existing) {
            throw new AppError(404, 'Purchase order not found', 'PO_NOT_FOUND');
          }
          if (existing.status === 'received') {
            throw new AppError(
              409,
              `Purchase order ${existing.poNumber} has already been received`,
              'ALREADY_RECEIVED'
            );
          }
          throw new AppError(
            409,
            `Purchase order must be approved before receiving (current status: ${existing.status})`,
            'NOT_APPROVED'
          );
        }

        // Sort deterministically by product ID to avoid lock-ordering deadlocks
        const sortedItems = [...order.items].sort((a, b) =>
          a.product.toString().localeCompare(b.product.toString())
        );

        const movements = [];
        for (const item of sortedItems) {
          const updatedProduct = await Product.findOneAndUpdate(
            { _id: item.product },
            {
              $inc: { quantity: item.quantity },
              $set: { updatedBy: req.user._id },
            },
            { new: true, session }
          );

          if (!updatedProduct) {
            throw new AppError(
              404,
              `Product ${item.sku} referenced by PO no longer exists`,
              'PRODUCT_NOT_FOUND'
            );
          }

          movements.push({
            product: updatedProduct._id,
            productSku: updatedProduct.sku,
            productName: updatedProduct.name,
            type: 'purchase_receive',
            changeQty: item.quantity,
            previousQty: updatedProduct.quantity - item.quantity,
            newQty: updatedProduct.quantity,
            referenceType: 'PurchaseOrder',
            referenceId: order._id,
            note: `Received ${order.poNumber}`,
            performedBy: req.user._id,
          });
        }

        await StockMovement.insertMany(movements, { session });
        receivedOrderId = order._id;
      });
    } catch (err) {
      if (isReplicaSetError(err)) {
        throw new AppError(
          503,
          'MongoDB transactions require a replica set (rs0). Enable rs0 on your local MongoDB instance to receive purchase orders.',
          'TRANSACTIONS_REQUIRED'
        );
      }
      throw err;
    } finally {
      await session.endSession();
    }

    const populated = await populatePo(PurchaseOrder.findById(receivedOrderId));
    res.json({ purchaseOrder: populated.toJSON() });
  })
);

export default router;

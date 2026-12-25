import mongoose from 'mongoose';
import crypto from 'node:crypto';
import { Router } from 'express';
import { Sale } from '../models/Sale.js';
import { Product } from '../models/Product.js';
import { StockMovement } from '../models/StockMovement.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParamSchema } from '../validators/common.js';
import { createSaleSchema, listSalesQuerySchema } from '../validators/sale.js';
import { AppError, asyncHandler } from '../utils/errors.js';

const router = Router();

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

function generateInvoiceNumber() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `INV-${y}${m}${d}-${suffix}`;
}

function isReplicaSetError(err) {
  const msg = String(err?.message || '');
  return (
    err?.code === 20 ||
    msg.includes('Transaction numbers are only allowed on a replica set member') ||
    msg.includes('replica set')
  );
}

// All authenticated roles (admin, manager, staff) can create & view sales
router.use(requireAuth);

// List sales invoices
router.get(
  '/',
  validate({ query: listSalesQuerySchema }),
  asyncHandler(async (req, res) => {
    const { search, from, to, limit } = req.validated.query;
    const filter = {};

    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter.$or = [
        { invoiceNumber: regex },
        { customerName: regex },
        { customerPhone: regex },
      ];
    }

    if (from || to) {
      filter.createdAt = {};
      if (from) {
        const fromDate = new Date(from);
        if (!Number.isNaN(fromDate.getTime())) {
          filter.createdAt.$gte = fromDate;
        }
      }
      if (to) {
        const toDate = new Date(to);
        if (!Number.isNaN(toDate.getTime())) {
          toDate.setHours(23, 59, 59, 999);
          filter.createdAt.$lte = toDate;
        }
      }
      if (Object.keys(filter.createdAt).length === 0) {
        delete filter.createdAt;
      }
    }

    const sales = await Sale.find(filter)
      .populate('createdBy', 'name email role')
      .sort({ createdAt: -1 })
      .limit(limit);

    res.json({
      sales: sales.map((s) => s.toJSON()),
    });
  })
);

// Get single invoice by ID (for printable view)
router.get(
  '/:id',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const sale = await Sale.findById(req.validated.params.id).populate(
      'createdBy',
      'name email role'
    );
    if (!sale) {
      throw new AppError(404, 'Invoice not found', 'SALE_NOT_FOUND');
    }
    res.json({ sale: sale.toJSON() });
  })
);

// Create a multi-item sale inside a MongoDB transaction
router.post(
  '/',
  validate({ body: createSaleSchema }),
  asyncHandler(async (req, res) => {
    const { customerName, customerPhone, items, discountAmount, taxRate, paymentMethod, notes } =
      req.body;

    // Consolidate duplicate product IDs and sort deterministically to prevent write-lock deadlocks
    const qtyByProduct = new Map();
    for (const item of items) {
      qtyByProduct.set(item.productId, (qtyByProduct.get(item.productId) || 0) + item.quantity);
    }
    const consolidatedItems = [...qtyByProduct.entries()]
      .map(([productId, quantity]) => ({ productId, quantity }))
      .sort((a, b) => a.productId.localeCompare(b.productId));

    const session = await mongoose.startSession();
    let createdSale = null;

    try {
      await session.withTransaction(async () => {
        const invoiceItems = [];
        const pendingMovements = [];
        let subtotal = 0;

        for (const item of consolidatedItems) {
          // Atomic conditional decrement INSIDE the transaction:
          // guarantees stock never drops below zero even with two concurrent sales
          const updated = await Product.findOneAndUpdate(
            {
              _id: item.productId,
              isActive: true,
              quantity: { $gte: item.quantity },
            },
            {
              $inc: { quantity: -item.quantity },
              $set: { updatedBy: req.user._id },
            },
            { new: true, session }
          );

          if (!updated) {
            const existing = await Product.findById(item.productId).session(session);
            if (!existing) {
              throw new AppError(404, 'One of the selected products was not found', 'PRODUCT_NOT_FOUND');
            }
            if (!existing.isActive) {
              throw new AppError(
                400,
                `Product "${existing.name}" is inactive and cannot be sold`,
                'PRODUCT_INACTIVE'
              );
            }
            throw new AppError(
              409,
              `Insufficient stock for "${existing.name}" (${existing.sku}). Available: ${existing.quantity} ${existing.unit}, requested: ${item.quantity}`,
              'INSUFFICIENT_STOCK'
            );
          }

          // Server-calculated line totals from authoritative DB price
          const unitPrice = round2(updated.price);
          const lineTotal = round2(unitPrice * item.quantity);
          subtotal = round2(subtotal + lineTotal);

          invoiceItems.push({
            product: updated._id,
            sku: updated.sku,
            name: updated.name,
            unit: updated.unit,
            unitPrice,
            quantity: item.quantity,
            lineTotal,
          });

          pendingMovements.push({
            product: updated._id,
            productSku: updated.sku,
            productName: updated.name,
            type: 'sale',
            changeQty: -item.quantity,
            previousQty: updated.quantity + item.quantity,
            newQty: updated.quantity,
            referenceType: 'Sale',
            performedBy: req.user._id,
          });
        }

        const safeDiscount = round2(discountAmount);
        if (safeDiscount > subtotal) {
          throw new AppError(
            400,
            `Discount (₹${safeDiscount.toFixed(2)}) cannot exceed subtotal (₹${subtotal.toFixed(2)})`,
            'INVALID_DISCOUNT'
          );
        }

        const taxableAmount = round2(subtotal - safeDiscount);
        const taxAmount = round2((taxableAmount * taxRate) / 100);
        const grandTotal = round2(taxableAmount + taxAmount);

        const invoiceNumber = generateInvoiceNumber();
        const [sale] = await Sale.create(
          [
            {
              invoiceNumber,
              customerName,
              customerPhone,
              items: invoiceItems,
              subtotal,
              discountAmount: safeDiscount,
              taxRate,
              taxAmount,
              grandTotal,
              paymentMethod,
              notes,
              createdBy: req.user._id,
            },
          ],
          { session }
        );

        await StockMovement.insertMany(
          pendingMovements.map((m) => ({
            ...m,
            referenceId: sale._id,
            note: `Invoice ${invoiceNumber} (${customerName})`,
          })),
          { session }
        );

        createdSale = sale;
      });
    } catch (err) {
      if (isReplicaSetError(err)) {
        throw new AppError(
          503,
          'MongoDB transactions require a replica set (rs0). Enable rs0 on your local MongoDB instance to create sales.',
          'TRANSACTIONS_REQUIRED'
        );
      }
      throw err;
    } finally {
      await session.endSession();
    }

    const populated = await Sale.findById(createdSale._id).populate(
      'createdBy',
      'name email role'
    );

    res.status(201).json({ sale: populated.toJSON() });
  })
);

export default router;

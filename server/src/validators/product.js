import { z } from 'zod';
import { PRODUCT_CATEGORIES } from '../models/Product.js';
import { MOVEMENT_TYPES } from '../models/StockMovement.js';
import { objectIdSchema } from './common.js';

export const createProductSchema = z
  .object({
    sku: z
      .string()
      .trim()
      .min(2, 'SKU must be at least 2 characters')
      .max(40)
      .transform((v) => v.toUpperCase()),
    name: z.string().trim().min(2, 'Product name is required').max(140),
    brand: z.string().trim().max(80).optional().default(''),
    category: z.enum(PRODUCT_CATEGORIES).default('Other'),
    unit: z.string().trim().min(1).max(20).default('pcs'),
    price: z.coerce.number().finite().min(0, 'Price cannot be negative'),
    quantity: z.coerce
      .number()
      .int('Quantity must be a whole number')
      .min(0, 'Quantity cannot be negative')
      .default(0),
    minStock: z.coerce
      .number()
      .int('Minimum stock must be a whole number')
      .min(0, 'Minimum stock cannot be negative')
      .default(5),
    description: z.string().trim().max(400).optional().default(''),
    isActive: z.boolean().optional().default(true),
  })
  .strict();

// Notice: `quantity` is intentionally omitted (and rejected by .strict())
// so every stock change goes through /adjust-stock, sales, or PO receiving
// and is guaranteed to be recorded in stockMovements.
export const updateProductSchema = z
  .object({
    sku: z
      .string()
      .trim()
      .min(2)
      .max(40)
      .transform((v) => v.toUpperCase())
      .optional(),
    name: z.string().trim().min(2).max(140).optional(),
    brand: z.string().trim().max(80).optional(),
    category: z.enum(PRODUCT_CATEGORIES).optional(),
    unit: z.string().trim().min(1).max(20).optional(),
    price: z.coerce.number().finite().min(0, 'Price cannot be negative').optional(),
    minStock: z.coerce
      .number()
      .int('Minimum stock must be a whole number')
      .min(0, 'Minimum stock cannot be negative')
      .optional(),
    description: z.string().trim().max(400).optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  });

export const adjustStockSchema = z
  .object({
    direction: z.enum(['in', 'out']),
    amount: z.coerce
      .number()
      .int('Amount must be a whole number')
      .positive('Amount must be at least 1'),
    note: z.string().trim().min(2, 'Please provide a reason for the adjustment').max(300),
  })
  .strict();

export const listProductsQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  category: z.enum(PRODUCT_CATEGORIES).optional(),
  lowStock: z.enum(['true', 'false']).optional(),
  includeInactive: z.enum(['true', 'false']).optional(),
});

export const listMovementsQuerySchema = z.object({
  productId: objectIdSchema.optional(),
  type: z.enum(MOVEMENT_TYPES).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional().default(100),
});

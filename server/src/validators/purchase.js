import { z } from 'zod';
import { PO_STATUSES } from '../models/PurchaseOrder.js';
import { objectIdSchema } from './common.js';

export const createSupplierSchema = z
  .object({
    name: z.string().trim().min(2, 'Supplier name is required').max(140),
    contactPerson: z.string().trim().max(100).optional().default(''),
    phone: z.string().trim().min(5, 'Phone number is required').max(30),
    email: z
      .string()
      .trim()
      .email('Enter a valid email')
      .optional()
      .or(z.literal(''))
      .default(''),
    address: z.string().trim().max(300).optional().default(''),
    gstNumber: z.string().trim().max(30).optional().default(''),
    notes: z.string().trim().max(400).optional().default(''),
  })
  .strict();

export const updateSupplierSchema = z
  .object({
    name: z.string().trim().min(2).max(140).optional(),
    contactPerson: z.string().trim().max(100).optional(),
    phone: z.string().trim().min(5).max(30).optional(),
    email: z.string().trim().email('Enter a valid email').or(z.literal('')).optional(),
    address: z.string().trim().max(300).optional(),
    gstNumber: z.string().trim().max(30).optional(),
    notes: z.string().trim().max(400).optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  });

export const listSuppliersQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  includeInactive: z.enum(['true', 'false']).optional(),
});

const poLineInputSchema = z
  .object({
    productId: objectIdSchema,
    quantity: z.coerce
      .number()
      .int('Quantity must be a whole number')
      .positive('Quantity must be at least 1'),
    unitCost: z.coerce
      .number()
      .finite()
      .min(0, 'Unit cost cannot be negative'),
  })
  .strict();

export const createPurchaseOrderSchema = z
  .object({
    supplierId: objectIdSchema,
    items: z
      .array(poLineInputSchema)
      .min(1, 'Add at least one product to the purchase order')
      .max(100),
    expectedDate: z.string().trim().optional().or(z.literal('')),
    notes: z.string().trim().max(400).optional().default(''),
  })
  .strict();

export const listPurchaseOrdersQuerySchema = z.object({
  status: z.enum(PO_STATUSES).optional(),
  supplierId: objectIdSchema.optional(),
});

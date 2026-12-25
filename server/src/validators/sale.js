import { z } from 'zod';
import { PAYMENT_METHODS } from '../models/Sale.js';
import { objectIdSchema } from './common.js';

const saleLineInputSchema = z
  .object({
    productId: objectIdSchema,
    quantity: z.coerce
      .number()
      .int('Quantity must be a whole number')
      .positive('Quantity must be at least 1'),
  })
  .strict();

// Prices, subtotal, taxAmount, grandTotal, and invoiceNumber are strictly
// calculated on the server and rejected here via .strict().
export const createSaleSchema = z
  .object({
    customerName: z.string().trim().min(1).max(120).optional().default('Walk-in Customer'),
    customerPhone: z.string().trim().max(30).optional().default(''),
    items: z
      .array(saleLineInputSchema)
      .min(1, 'Add at least one product to create a sale')
      .max(100, 'Maximum 100 line items per invoice'),
    discountAmount: z.coerce
      .number()
      .finite()
      .min(0, 'Discount cannot be negative')
      .optional()
      .default(0),
    taxRate: z.coerce
      .number()
      .finite()
      .min(0, 'Tax rate cannot be negative')
      .max(50, 'Tax rate cannot exceed 50%')
      .optional()
      .default(0),
    paymentMethod: z.enum(PAYMENT_METHODS).optional().default('cash'),
    notes: z.string().trim().max(400).optional().default(''),
  })
  .strict();

export const listSalesQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  limit: z.coerce.number().int().min(1).max(200).optional().default(100),
});

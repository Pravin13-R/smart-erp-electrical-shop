import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/errors.js';
import { getDashboardMetrics, getWeeklySummaryData } from '../services/analytics.js';
import { generateExplanation, isGeminiConfigured } from '../services/gemini.js';
import { env } from '../config/env.js';

const router = Router();

const formatINR = (val) =>
  `₹${Number(val || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

const askSchema = z
  .object({
    question: z
      .string()
      .trim()
      .min(3, 'Enter a question about sales or stock')
      .max(400, 'Question is too long'),
  })
  .strict();

// Strictly read-only, admin & manager only
router.use(requireAuth, requireRole('admin', 'manager'));

// Status endpoint (never leaks the API key!)
router.get('/status', (_req, res) => {
  res.json({
    configured: isGeminiConfigured(),
    model: isGeminiConfigured() ? env.GEMINI_MODEL : null,
    readOnly: true,
  });
});

// 1. Reorder explanation (code calculates shortfalls & suggested quantities; AI only explains)
router.post(
  '/reorder-explanation',
  asyncHandler(async (_req, res) => {
    const metrics = await getDashboardMetrics();
    const lowStock = metrics.lowStock;

    const fallbackLines =
      lowStock.length === 0
        ? ['All active products are currently above their minimum stock threshold. No reorders are urgently needed.']
        : [
            `There are ${lowStock.length} item(s) at or below minimum stock (${lowStock.filter((i) => i.isOutOfStock).length} out of stock):`,
            ...lowStock.map(
              (item) =>
                `• ${item.sku} — ${item.name}: ${item.quantity} left (min ${item.minStock} ${item.unit}, sold ${item.soldLast30Days} in last 30 days). Suggested reorder: ${item.suggestedReorderQty} ${item.unit}.`
            ),
          ];

    const result = await generateExplanation({
      systemInstruction:
        'Explain why each low-stock electrical item should be reordered, prioritizing out-of-stock and fast-moving items.',
      userPrompt:
        'Provide a clear, prioritized reorder explanation for these low-stock electrical shop items.',
      data: {
        lowStockCount: lowStock.length,
        items: lowStock,
        openPurchaseOrders: metrics.pendingOrders,
      },
      fallbackText: fallbackLines.join('\n'),
    });

    res.json({
      ...result,
      data: {
        lowStockCount: lowStock.length,
        items: lowStock,
        openPurchaseOrders: metrics.pendingOrders,
      },
    });
  })
);

// 2. Weekly summary (code computes 7-day & prior 7-day totals; AI only explains)
router.post(
  '/weekly-summary',
  asyncHandler(async (_req, res) => {
    const weekly = await getWeeklySummaryData();

    const changeLine =
      weekly.revenueChangePct === null
        ? 'No previous-week sales data is available for percentage comparison.'
        : `Revenue changed by ${weekly.revenueChangePct >= 0 ? '+' : ''}${weekly.revenueChangePct}% compared with the prior 7 days (${formatINR(weekly.previousWeek.revenue)}).`;

    const fallbackLines = [
      `Weekly Sales Summary (last 7 days):`,
      `• Total revenue: ${formatINR(weekly.thisWeek.revenue)} across ${weekly.thisWeek.count} invoice(s) and ${weekly.thisWeek.unitsSold} unit(s) sold.`,
      `• ${changeLine}`,
      weekly.bestSellersLast30Days.length > 0
        ? `• Top seller (30d): ${weekly.bestSellersLast30Days[0].name} (${weekly.bestSellersLast30Days[0].unitsSold} units, ${formatINR(weekly.bestSellersLast30Days[0].revenue)}).`
        : '• Top seller (30d): No sales recorded yet.',
      `• Low-stock items: ${weekly.lowStockItems.length} item(s) at or below minimum stock.`,
      `• Open purchase orders: ${weekly.pendingOrders.pendingCount} pending, ${weekly.pendingOrders.approvedCount} approved (${formatINR(weekly.pendingOrders.totalPendingValue)} total).`,
    ];

    const result = await generateExplanation({
      systemInstruction:
        'Write a crisp weekly executive summary for the electrical shop owner covering revenue trend, top sellers, slow movers, low stock, and pending purchase orders.',
      userPrompt: 'Summarize this week’s shop performance using only the calculated JSON figures.',
      data: weekly,
      fallbackText: fallbackLines.join('\n'),
    });

    res.json({
      ...result,
      data: weekly,
    });
  })
);

// 3. Q&A about sales & stock (read-only; code supplies calculated metrics)
router.post(
  '/ask',
  validate({ body: askSchema }),
  asyncHandler(async (req, res) => {
    const { question } = req.body;
    const metrics = await getDashboardMetrics();

    const fallbackText = buildFallbackAnswer(question, metrics);

    const result = await generateExplanation({
      systemInstruction:
        'Answer the user’s question about electrical shop sales, stock levels, best/slow sellers, or pending purchase orders using strictly the calculated JSON data. If the data cannot answer the question, say so plainly.',
      userPrompt: `User question: ${question}`,
      data: metrics,
      fallbackText,
    });

    res.json({
      ...result,
      question,
      data: {
        todaySales: metrics.todaySales,
        monthSales: metrics.monthSales,
        inventorySummary: metrics.inventorySummary,
        pendingOrders: {
          pendingCount: metrics.pendingOrders.pendingCount,
          approvedCount: metrics.pendingOrders.approvedCount,
          totalPendingValue: metrics.pendingOrders.totalPendingValue,
        },
      },
    });
  })
);

function buildFallbackAnswer(question, m) {
  const q = question.toLowerCase();

  if (q.includes('low') || q.includes('reorder') || q.includes('out of stock')) {
    if (m.lowStock.length === 0) {
      return 'All active products are currently above their minimum stock levels.';
    }
    return [
      `${m.lowStock.length} item(s) are low or out of stock:`,
      ...m.lowStock
        .slice(0, 8)
        .map(
          (i) =>
            `• ${i.sku} — ${i.name}: ${i.quantity}/${i.minStock} ${i.unit} (suggested reorder: ${i.suggestedReorderQty})`
        ),
    ].join('\n');
  }

  if (q.includes('best') || q.includes('top') || q.includes('fast')) {
    if (m.bestSellers.length === 0) return 'No sales recorded in the last 30 days yet.';
    return [
      'Top sellers (last 30 days):',
      ...m.bestSellers.map(
        (i, idx) =>
          `${idx + 1}. ${i.name} — ${i.unitsSold} ${i.unit} sold (${formatINR(i.revenue)})`
      ),
    ].join('\n');
  }

  if (q.includes('slow') || q.includes('dead') || q.includes('least')) {
    return [
      'Slowest moving products (last 30 days):',
      ...m.slowSellers.map(
        (i) =>
          `• ${i.sku} — ${i.name}: ${i.unitsSold} sold, ${i.currentStock} ${i.unit} in stock`
      ),
    ].join('\n');
  }

  if (q.includes('pending') || q.includes('order') || q.includes('purchase') || q.includes('po')) {
    return `Open purchase orders: ${m.pendingOrders.pendingCount} pending, ${m.pendingOrders.approvedCount} approved (awaiting delivery). Total open value: ${formatINR(m.pendingOrders.totalPendingValue)}.`;
  }

  return [
    `Live ERP Snapshot (code-calculated):`,
    `• Today's sales: ${formatINR(m.todaySales.revenue)} (${m.todaySales.count} invoices, ${m.todaySales.unitsSold} units)`,
    `• This month's sales: ${formatINR(m.monthSales.revenue)} (${m.monthSales.count} invoices)`,
    `• Inventory: ${m.inventorySummary.totalSkus} SKUs, ${m.inventorySummary.totalUnits} units, value ${formatINR(m.inventorySummary.inventoryValue)}`,
    `• Low stock alerts: ${m.inventorySummary.lowStockCount} (${m.inventorySummary.outOfStockCount} out of stock)`,
    `• Open POs: ${m.pendingOrders.pendingCount} pending, ${m.pendingOrders.approvedCount} approved`,
  ].join('\n');
}

export default router;

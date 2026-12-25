import { Sale } from '../models/Sale.js';
import { Product } from '../models/Product.js';
import { PurchaseOrder } from '../models/PurchaseOrder.js';

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

function startOfDay(date = new Date()) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function startOfMonth(date = new Date()) {
  return new Date(date.getFullYear(), date.getMonth(), 1, 0, 0, 0, 0);
}

function daysAgo(days) {
  const d = startOfDay();
  d.setDate(d.getDate() - days);
  return d;
}

async function aggregateSalesSince(sinceDate, untilDate = null) {
  const match = { createdAt: { $gte: sinceDate } };
  if (untilDate) {
    match.createdAt.$lt = untilDate;
  }

  const [result] = await Sale.aggregate([
    { $match: match },
    {
      $project: {
        grandTotal: 1,
        units: { $sum: '$items.quantity' },
      },
    },
    {
      $group: {
        _id: null,
        revenue: { $sum: '$grandTotal' },
        count: { $sum: 1 },
        unitsSold: { $sum: '$units' },
      },
    },
  ]);

  return {
    revenue: round2(result?.revenue || 0),
    count: result?.count || 0,
    unitsSold: result?.unitsSold || 0,
  };
}

export async function getDashboardMetrics() {
  const todayStart = startOfDay();
  const monthStart = startOfMonth();
  const last7Start = daysAgo(6);
  const last30Start = daysAgo(29);

  const localTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

  const [todaySales, monthSales, dailyRaw, sold30Raw, allActiveProducts, openOrders] =
    await Promise.all([
      aggregateSalesSince(todayStart),
      aggregateSalesSince(monthStart),
      Sale.aggregate([
        { $match: { createdAt: { $gte: last7Start } } },
        {
          $group: {
            _id: {
              $dateToString: {
                format: '%Y-%m-%d',
                date: '$createdAt',
                timezone: localTimeZone,
              },
            },
            revenue: { $sum: '$grandTotal' },
            count: { $sum: 1 },
          },
        },
      ]),
      Sale.aggregate([
        { $match: { createdAt: { $gte: last30Start } } },
        { $unwind: '$items' },
        {
          $group: {
            _id: '$items.product',
            unitsSold: { $sum: '$items.quantity' },
            revenue: { $sum: '$items.lineTotal' },
          },
        },
      ]),
      Product.find({ isActive: true }).sort({ name: 1 }).lean(),
      PurchaseOrder.find({ status: { $in: ['pending', 'approved'] } })
        .populate('supplier', 'name')
        .sort({ createdAt: -1 })
        .lean(),
    ]);

  // Build continuous 7-day trend
  const dailyMap = new Map(dailyRaw.map((r) => [r._id, r]));
  const last7DaysSales = [];
  for (let i = 6; i >= 0; i -= 1) {
    const dt = daysAgo(i);
    const key = [
      dt.getFullYear(),
      String(dt.getMonth() + 1).padStart(2, '0'),
      String(dt.getDate()).padStart(2, '0'),
    ].join('-');
    const row = dailyMap.get(key);
    last7DaysSales.push({
      date: key,
      label: dt.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' }),
      revenue: round2(row?.revenue || 0),
      count: row?.count || 0,
    });
  }

  // Combine 30-day sales with active product catalog
  const soldMap = new Map(
    sold30Raw.map((r) => [
      r._id.toString(),
      { unitsSold: r.unitsSold, revenue: round2(r.revenue) },
    ])
  );

  const productPerf = allActiveProducts.map((p) => {
    const stats = soldMap.get(p._id.toString()) || { unitsSold: 0, revenue: 0 };
    return {
      id: p._id.toString(),
      sku: p.sku,
      name: p.name,
      category: p.category,
      unit: p.unit,
      price: p.price,
      currentStock: p.quantity,
      minStock: p.minStock,
      unitsSold: stats.unitsSold,
      revenue: stats.revenue,
    };
  });

  const bestSellers = [...productPerf]
    .filter((p) => p.unitsSold > 0)
    .sort((a, b) => b.unitsSold - a.unitsSold || b.revenue - a.revenue)
    .slice(0, 5);

  const slowSellers = [...productPerf]
    .sort((a, b) => a.unitsSold - b.unitsSold || b.currentStock - a.currentStock)
    .slice(0, 5);

  const lowStock = allActiveProducts
    .filter((p) => p.quantity <= p.minStock)
    .map((p) => {
      const targetQty = Math.max(p.minStock * 2, p.minStock + 5);
      const suggestedReorderQty = Math.max(1, targetQty - p.quantity);
      const soldLast30 = soldMap.get(p._id.toString())?.unitsSold || 0;
      return {
        id: p._id.toString(),
        sku: p.sku,
        name: p.name,
        category: p.category,
        unit: p.unit,
        price: p.price,
        quantity: p.quantity,
        minStock: p.minStock,
        shortfall: Math.max(0, p.minStock - p.quantity),
        suggestedReorderQty,
        soldLast30Days: soldLast30,
        isOutOfStock: p.quantity === 0,
      };
    })
    .sort((a, b) => a.quantity - b.quantity || b.soldLast30Days - a.soldLast30Days);

  const pendingCount = openOrders.filter((o) => o.status === 'pending').length;
  const approvedCount = openOrders.filter((o) => o.status === 'approved').length;
  const totalPendingValue = round2(
    openOrders.reduce((sum, o) => sum + (o.totalAmount || 0), 0)
  );

  const inventorySummary = {
    totalSkus: allActiveProducts.length,
    totalUnits: allActiveProducts.reduce((sum, p) => sum + p.quantity, 0),
    lowStockCount: lowStock.length,
    outOfStockCount: lowStock.filter((p) => p.quantity === 0).length,
    inventoryValue: round2(
      allActiveProducts.reduce((sum, p) => sum + p.quantity * p.price, 0)
    ),
  };

  return {
    generatedAt: new Date().toISOString(),
    todaySales,
    monthSales,
    last7DaysSales,
    bestSellers,
    slowSellers,
    lowStock,
    pendingOrders: {
      totalOpen: openOrders.length,
      pendingCount,
      approvedCount,
      totalPendingValue,
      orders: openOrders.slice(0, 8).map((o) => ({
        id: o._id.toString(),
        poNumber: o.poNumber,
        supplierName: o.supplier?.name || 'Supplier',
        status: o.status,
        totalAmount: o.totalAmount,
        itemCount: o.items.reduce((sum, i) => sum + i.quantity, 0),
        createdAt: o.createdAt,
      })),
    },
    inventorySummary,
  };
}

export async function getWeeklySummaryData() {
  const thisWeekStart = daysAgo(6);
  const prevWeekStart = daysAgo(13);

  const [thisWeek, previousWeek, dashboard] = await Promise.all([
    aggregateSalesSince(thisWeekStart),
    aggregateSalesSince(prevWeekStart, thisWeekStart),
    getDashboardMetrics(),
  ]);

  let revenueChangePct = null;
  if (previousWeek.revenue > 0) {
    revenueChangePct = round2(
      ((thisWeek.revenue - previousWeek.revenue) / previousWeek.revenue) * 100
    );
  }

  return {
    periodDays: 7,
    thisWeek,
    previousWeek,
    revenueChangePct,
    bestSellersLast30Days: dashboard.bestSellers,
    slowSellersLast30Days: dashboard.slowSellers,
    lowStockItems: dashboard.lowStock,
    pendingOrders: {
      pendingCount: dashboard.pendingOrders.pendingCount,
      approvedCount: dashboard.pendingOrders.approvedCount,
      totalPendingValue: dashboard.pendingOrders.totalPendingValue,
    },
    inventorySummary: dashboard.inventorySummary,
  };
}

import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  TrendingUp,
  CalendarDays,
  AlertTriangle,
  Truck,
  ArrowRight,
  Loader2,
  Sparkles,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { apiRequest } from '../api/client.js';
import { RoleBadge } from '../components/RoleBadge.jsx';

const formatCurrency = (val) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(val || 0);

export function HomePage() {
  const { user } = useAuth();
  const canManage = user?.role === 'admin' || user?.role === 'manager';

  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest('/dashboard');
      setMetrics(data);
    } catch (err) {
      setError(err.message || 'Failed to load dashboard metrics');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const maxDailyRevenue = metrics
    ? Math.max(1, ...metrics.last7DaysSales.map((d) => d.revenue))
    : 1;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Welcome back, {user?.name}
            </h1>
            <RoleBadge role={user?.role} />
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Live overview of sales, inventory alerts, and purchase orders.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={loadDashboard}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
          <Link
            to="/sales"
            className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-400"
          >
            New Sale
            <ArrowRight className="h-4 w-4" />
          </Link>
          {canManage && (
            <Link
              to="/ai"
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800"
            >
              <Sparkles className="h-4 w-4 text-amber-400" />
              AI Insights
            </Link>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading || !metrics ? (
        <div className="flex justify-center rounded-2xl border border-slate-200 bg-white py-20">
          <Loader2 className="h-6 w-6 animate-spin text-amber-500" />
        </div>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <TrendingUp className="h-4 w-4 text-emerald-600" />
                Today&apos;s Sales
              </div>
              <div className="tabular-nums mt-3 text-2xl font-bold text-slate-900">
                {formatCurrency(metrics.todaySales.revenue)}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {metrics.todaySales.count} invoice(s) · {metrics.todaySales.unitsSold} units
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <CalendarDays className="h-4 w-4 text-sky-600" />
                Monthly Sales
              </div>
              <div className="tabular-nums mt-3 text-2xl font-bold text-slate-900">
                {formatCurrency(metrics.monthSales.revenue)}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {metrics.monthSales.count} invoice(s) · {metrics.monthSales.unitsSold} units
              </div>
            </div>

            <Link
              to="/products"
              className={`block rounded-2xl border p-5 shadow-xs transition hover:border-amber-400 ${
                metrics.inventorySummary.lowStockCount > 0
                  ? 'border-amber-300 bg-amber-50/60'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-700">
                <AlertTriangle className="h-4 w-4" />
                Low Stock
              </div>
              <div className="tabular-nums mt-3 text-2xl font-bold text-amber-950">
                {metrics.inventorySummary.lowStockCount}
              </div>
              <div className="mt-1 text-xs text-amber-800">
                {metrics.inventorySummary.outOfStockCount} out of stock ·{' '}
                {metrics.inventorySummary.totalSkus} total SKUs
              </div>
            </Link>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <Truck className="h-4 w-4 text-indigo-600" />
                Pending Orders
              </div>
              <div className="tabular-nums mt-3 text-2xl font-bold text-slate-900">
                {metrics.pendingOrders.totalOpen}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {metrics.pendingOrders.pendingCount} pending ·{' '}
                {metrics.pendingOrders.approvedCount} approved (
                {formatCurrency(metrics.pendingOrders.totalPendingValue)})
              </div>
            </div>
          </div>

          {/* 7-Day Trend Bar Chart */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">Last 7 Days Revenue</h2>
                <p className="text-xs text-slate-500">Server-calculated daily invoice totals</p>
              </div>
              <div className="text-right text-xs text-slate-500">
                Stock Value:{' '}
                <strong className="tabular-nums text-slate-900">
                  {formatCurrency(metrics.inventorySummary.inventoryValue)}
                </strong>
              </div>
            </div>
            <div className="grid h-44 grid-cols-7 items-end gap-3">
              {metrics.last7DaysSales.map((day) => {
                const heightPct =
                  day.revenue > 0 ? Math.max(8, (day.revenue / maxDailyRevenue) * 100) : 2;
                return (
                  <div
                    key={day.date}
                    className="flex h-full flex-col items-center justify-end gap-1.5"
                    title={`${day.label}: ${formatCurrency(day.revenue)} (${day.count} sales)`}
                  >
                    <span className="tabular-nums text-[10px] font-semibold text-slate-500">
                      {day.revenue > 0 ? `₹${Math.round(day.revenue)}` : ''}
                    </span>
                    <div
                      className={`w-full max-w-12 rounded-t-lg transition-all ${
                        day.revenue > 0 ? 'bg-amber-500 hover:bg-amber-400' : 'bg-slate-100'
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                    <span className="text-[11px] font-medium text-slate-600">
                      {day.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Best & Slow Sellers */}
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <h2 className="text-base font-bold text-slate-900">Best Sellers (30 Days)</h2>
              <p className="mt-0.5 text-xs text-slate-500">Highest units sold</p>
              {metrics.bestSellers.length === 0 ? (
                <p className="mt-6 text-sm text-slate-500">No sales recorded in the last 30 days.</p>
              ) : (
                <div className="mt-4 divide-y divide-slate-100">
                  {metrics.bestSellers.map((p, idx) => (
                    <div key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-slate-900">
                          {idx + 1}. {p.name}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {p.sku} · {p.currentStock} {p.unit} left
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="tabular-nums text-sm font-bold text-emerald-700">
                          {p.unitsSold} sold
                        </div>
                        <div className="tabular-nums text-xs text-slate-500">
                          {formatCurrency(p.revenue)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <h2 className="text-base font-bold text-slate-900">Slow Sellers (30 Days)</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Lowest movement — review pricing or stock levels
              </p>
              <div className="mt-4 divide-y divide-slate-100">
                {metrics.slowSellers.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-slate-900">
                        {p.name}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {p.sku} · {p.currentStock} {p.unit} in stock
                      </div>
                    </div>
                    <div className="tabular-nums shrink-0 text-sm font-semibold text-slate-600">
                      {p.unitsSold} sold
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Low Stock Watchlist & Pending POs */}
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">Low Stock Watchlist</h2>
                <Link to="/products" className="text-xs font-semibold text-amber-700 hover:underline">
                  View all
                </Link>
              </div>
              {metrics.lowStock.length === 0 ? (
                <p className="mt-5 text-sm text-emerald-700">
                  All products are above their minimum stock thresholds.
                </p>
              ) : (
                <div className="mt-4 divide-y divide-slate-100">
                  {metrics.lowStock.slice(0, 6).map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-slate-900">
                          {p.name}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {p.sku} · Suggest reorder: {p.suggestedReorderQty} {p.unit}
                        </div>
                      </div>
                      <span
                        className={`tabular-nums shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                          p.isOutOfStock
                            ? 'border-rose-200 bg-rose-50 text-rose-700'
                            : 'border-amber-200 bg-amber-50 text-amber-800'
                        }`}
                      >
                        {p.quantity} / {p.minStock}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">Open Purchase Orders</h2>
                {canManage && (
                  <Link
                    to="/purchases"
                    className="text-xs font-semibold text-amber-700 hover:underline"
                  >
                    Manage POs
                  </Link>
                )}
              </div>
              {metrics.pendingOrders.orders.length === 0 ? (
                <p className="mt-5 text-sm text-slate-500">No pending or approved purchase orders.</p>
              ) : (
                <div className="mt-4 divide-y divide-slate-100">
                  {metrics.pendingOrders.orders.map((po) => (
                    <div key={po.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-slate-900">
                            {po.poNumber}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize ${
                              po.status === 'approved'
                                ? 'bg-sky-100 text-sky-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {po.status}
                          </span>
                        </div>
                        <div className="truncate text-xs text-slate-500">
                          {po.supplierName} · {po.itemCount} units
                        </div>
                      </div>
                      <div className="tabular-nums shrink-0 text-sm font-bold text-slate-900">
                        {formatCurrency(po.totalAmount)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}

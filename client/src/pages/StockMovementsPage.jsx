import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, RefreshCw, Loader2, AlertCircle, ArrowLeftRight } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';

const TYPE_META = {
  opening_stock: { label: 'Opening Stock', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  sale: { label: 'Sale', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  purchase_receive: {
    label: 'PO Received',
    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  adjustment_in: {
    label: 'Adjust In',
    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  adjustment_out: {
    label: 'Adjust Out',
    cls: 'bg-amber-50 text-amber-800 border-amber-200',
  },
};

export function StockMovementsPage() {
  const { user } = useAuth();
  const canSeeInactive = user?.role === 'admin' || user?.role === 'manager';
  const [searchParams, setSearchParams] = useSearchParams();
  const initialProductId = searchParams.get('productId') || '';

  const [movements, setMovements] = useState([]);
  const [products, setProducts] = useState([]);
  const [productId, setProductId] = useState(initialProductId);
  const [type, setType] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest(`/products${canSeeInactive ? '?includeInactive=true' : ''}`)
      .then((data) => setProducts(data.products || []))
      .catch(() => {});
  }, [canSeeInactive]);

  const loadMovements = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (productId) params.set('productId', productId);
      if (type) params.set('type', type);
      params.set('limit', '150');
      const data = await apiRequest(`/stock-movements?${params.toString()}`);
      setMovements(data.movements || []);
    } catch (err) {
      setError(err.message || 'Failed to load stock movements');
    } finally {
      setLoading(false);
    }
  }, [productId, type]);

  useEffect(() => {
    loadMovements();
  }, [loadMovements]);

  const handleProductFilterChange = (nextId) => {
    setProductId(nextId);
    if (nextId) {
      setSearchParams({ productId: nextId });
    } else {
      setSearchParams({});
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <Link
            to="/products"
            className="mb-1 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Products
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Stock Movement History
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Complete audit log of every opening balance, adjustment, sale, and purchase receipt.
          </p>
        </div>
        <button
          type="button"
          onClick={loadMovements}
          className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-4 w-4" />
          Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row">
        <select
          value={productId}
          onChange={(e) => handleProductFilterChange(e.target.value)}
          className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
        >
          <option value="">All products</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.sku} — {p.name}
            </option>
          ))}
        </select>

        <select
          value={type}
          onChange={(e) => setType(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
        >
          <option value="">All movement types</option>
          <option value="opening_stock">Opening Stock</option>
          <option value="adjustment_in">Adjustment In</option>
          <option value="adjustment_out">Adjustment Out</option>
          <option value="sale">Sale</option>
          <option value="purchase_receive">Purchase Received</option>
        </select>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3.5">Date &amp; Time</th>
                <th className="px-4 py-3.5">Product</th>
                <th className="px-4 py-3.5">Type</th>
                <th className="px-4 py-3.5 text-right">Change</th>
                <th className="px-4 py-3.5 text-right">Before → After</th>
                <th className="px-4 py-3.5">Note</th>
                <th className="px-4 py-3.5">By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin text-amber-500" />
                  </td>
                </tr>
              ) : movements.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-slate-500">
                    <ArrowLeftRight className="mx-auto mb-2 h-8 w-8 text-slate-300" />
                    No stock movements recorded yet.
                  </td>
                </tr>
              ) : (
                movements.map((m) => {
                  const meta = TYPE_META[m.type] || {
                    label: m.type,
                    cls: 'bg-slate-100 text-slate-700 border-slate-200',
                  };
                  const isPositive = m.changeQty > 0;
                  return (
                    <tr key={m.id} className="hover:bg-slate-50/80">
                      <td className="tabular-nums whitespace-nowrap px-4 py-3.5 text-xs text-slate-500">
                        {new Date(m.createdAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-mono text-xs font-semibold text-slate-700">
                          {m.productSku}
                        </div>
                        <div className="text-xs text-slate-600">{m.productName}</div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.cls}`}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td
                        className={`tabular-nums whitespace-nowrap px-4 py-3.5 text-right font-bold ${
                          isPositive ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {isPositive ? `+${m.changeQty}` : m.changeQty}
                      </td>
                      <td className="tabular-nums whitespace-nowrap px-4 py-3.5 text-right text-xs text-slate-600">
                        {m.previousQty} → <strong className="text-slate-900">{m.newQty}</strong>
                      </td>
                      <td className="max-w-xs truncate px-4 py-3.5 text-xs text-slate-600">
                        {m.note || '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-600">
                        {m.performedBy ? (
                          <div>
                            <div className="font-medium text-slate-800">
                              {m.performedBy.name}
                            </div>
                            <div className="capitalize text-slate-400">
                              {m.performedBy.role}
                            </div>
                          </div>
                        ) : (
                          'System'
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

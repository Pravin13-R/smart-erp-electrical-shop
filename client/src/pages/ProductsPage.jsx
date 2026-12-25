import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus,
  Search,
  AlertTriangle,
  Pencil,
  SlidersHorizontal,
  History,
  Trash2,
  X,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Package,
  ArrowUpCircle,
  ArrowDownCircle,
} from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';

const formatCurrency = (val) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(val || 0);

const EMPTY_FORM = {
  sku: '',
  name: '',
  brand: '',
  category: 'Wires & Cables',
  unit: 'pcs',
  price: '',
  quantity: '0',
  minStock: '5',
  description: '',
  isActive: true,
};

export function ProductsPage() {
  const { user } = useAuth();
  const canManage = user?.role === 'admin' || user?.role === 'manager';
  const isAdmin = user?.role === 'admin';

  const [products, setProducts] = useState([]);
  const [summary, setSummary] = useState(null);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [includeInactive, setIncludeInactive] = useState(false);

  // Add / Edit modal state
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Stock adjustment modal state
  const [adjustTarget, setAdjustTarget] = useState(null);
  const [adjustForm, setAdjustForm] = useState({ direction: 'in', amount: '1', note: '' });
  const [adjustError, setAdjustError] = useState('');
  const [adjusting, setAdjusting] = useState(false);

  useEffect(() => {
    apiRequest('/products/meta/categories')
      .then((data) => setCategories(data.categories || []))
      .catch(() => {});
  }, []);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (category) params.set('category', category);
      if (lowStockOnly) params.set('lowStock', 'true');
      if (canManage && includeInactive) params.set('includeInactive', 'true');
      const qs = params.toString();
      const data = await apiRequest(`/products${qs ? `?${qs}` : ''}`);
      setProducts(data.products);
      setSummary(data.summary);
    } catch (err) {
      setError(err.message || 'Failed to load products');
    } finally {
      setLoading(false);
    }
  }, [search, category, lowStockOnly, includeInactive, canManage]);

  useEffect(() => {
    const timer = setTimeout(loadProducts, 200);
    return () => clearTimeout(timer);
  }, [loadProducts]);

  const openAddModal = () => {
    setEditingProduct(null);
    setForm({
      ...EMPTY_FORM,
      category: categories[0] || 'Wires & Cables',
    });
    setFormError('');
    setProductModalOpen(true);
  };

  const openEditModal = (product) => {
    setEditingProduct(product);
    setForm({
      sku: product.sku,
      name: product.name,
      brand: product.brand || '',
      category: product.category,
      unit: product.unit,
      price: String(product.price),
      quantity: String(product.quantity),
      minStock: String(product.minStock),
      description: product.description || '',
      isActive: product.isActive,
    });
    setFormError('');
    setProductModalOpen(true);
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      if (editingProduct) {
        const payload = {
          sku: form.sku.trim().toUpperCase(),
          name: form.name.trim(),
          brand: form.brand.trim(),
          category: form.category,
          unit: form.unit.trim(),
          price: Number(form.price),
          minStock: Number(form.minStock),
          description: form.description.trim(),
          isActive: form.isActive,
        };
        await apiRequest(`/products/${editingProduct.id}`, { method: 'PATCH', body: payload });
        setSuccess(`Updated "${payload.name}"`);
      } else {
        const payload = {
          sku: form.sku.trim().toUpperCase(),
          name: form.name.trim(),
          brand: form.brand.trim(),
          category: form.category,
          unit: form.unit.trim(),
          price: Number(form.price),
          quantity: Number(form.quantity),
          minStock: Number(form.minStock),
          description: form.description.trim(),
          isActive: true,
        };
        await apiRequest('/products', { method: 'POST', body: payload });
        setSuccess(`Added "${payload.name}"`);
      }
      setProductModalOpen(false);
      await loadProducts();
    } catch (err) {
      const detailMsg = err.details?.map((d) => `${d.field}: ${d.message}`).join('; ');
      setFormError(detailMsg || err.message || 'Failed to save product');
    } finally {
      setSaving(false);
    }
  };

  const openAdjustModal = (product) => {
    setAdjustTarget(product);
    setAdjustForm({ direction: 'in', amount: '1', note: '' });
    setAdjustError('');
  };

  const handleAdjustStock = async (e) => {
    e.preventDefault();
    setAdjustError('');
    setAdjusting(true);
    try {
      const data = await apiRequest(`/products/${adjustTarget.id}/adjust-stock`, {
        method: 'POST',
        body: {
          direction: adjustForm.direction,
          amount: Number(adjustForm.amount),
          note: adjustForm.note.trim(),
        },
      });
      setSuccess(
        `Adjusted stock for ${data.product.sku}: ${data.movement.previousQty} → ${data.movement.newQty} ${data.product.unit}`
      );
      setAdjustTarget(null);
      await loadProducts();
    } catch (err) {
      const detailMsg = err.details?.map((d) => `${d.field}: ${d.message}`).join('; ');
      setAdjustError(detailMsg || err.message || 'Stock adjustment failed');
    } finally {
      setAdjusting(false);
    }
  };

  const handleDeactivate = async (product) => {
    if (!window.confirm(`Deactivate "${product.name}" (${product.sku})?`)) return;
    setError('');
    setSuccess('');
    try {
      await apiRequest(`/products/${product.id}`, { method: 'DELETE' });
      setSuccess(`Deactivated "${product.name}"`);
      await loadProducts();
    } catch (err) {
      setError(err.message || 'Failed to deactivate product');
    }
  };

  const previewNewQty = adjustTarget
    ? adjustTarget.quantity +
      (adjustForm.direction === 'in' ? 1 : -1) * (Number(adjustForm.amount) || 0)
    : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Products &amp; Inventory
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {canManage
              ? 'Manage electrical catalog, pricing, minimum stock thresholds, and stock adjustments.'
              : 'Read-only stock view. Contact a manager or admin to update inventory.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/stock-movements"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <History className="h-4 w-4" />
            Stock History
          </Link>
          {canManage && (
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" />
              Add Product
            </button>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      {summary && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Active SKUs
            </div>
            <div className="tabular-nums mt-2 text-2xl font-bold text-slate-900">
              {summary.totalSkus}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {summary.totalUnits.toLocaleString('en-IN')} total units
            </div>
          </div>

          <div
            className={`rounded-xl border p-4 shadow-xs ${
              summary.lowStockCount > 0
                ? 'border-amber-300 bg-amber-50/70'
                : 'border-slate-200 bg-white'
            }`}
          >
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-700">
              <AlertTriangle className="h-3.5 w-3.5" />
              Low Stock Alerts
            </div>
            <div className="tabular-nums mt-2 text-2xl font-bold text-amber-900">
              {summary.lowStockCount}
            </div>
            <div className="mt-1 text-xs text-amber-700">At or below min stock</div>
          </div>

          <div
            className={`rounded-xl border p-4 shadow-xs ${
              summary.outOfStockCount > 0
                ? 'border-rose-200 bg-rose-50/70'
                : 'border-slate-200 bg-white'
            }`}
          >
            <div className="text-xs font-semibold uppercase tracking-wider text-rose-700">
              Out of Stock
            </div>
            <div className="tabular-nums mt-2 text-2xl font-bold text-rose-900">
              {summary.outOfStockCount}
            </div>
            <div className="mt-1 text-xs text-rose-700">Zero quantity items</div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Stock Value
            </div>
            <div className="tabular-nums mt-2 text-2xl font-bold text-slate-900">
              {formatCurrency(summary.inventoryValue)}
            </div>
            <div className="mt-1 text-xs text-slate-500">At unit selling price</div>
          </div>
        </div>
      )}

      {/* Low Stock Alert Banner */}
      {summary && summary.lowStockCount > 0 && !lowStockOnly && (
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5 text-sm text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            <span>
              <strong>{summary.lowStockCount}</strong> product
              {summary.lowStockCount === 1 ? ' is' : 's are'} at or below minimum stock
              {summary.outOfStockCount > 0
                ? ` (${summary.outOfStockCount} out of stock)`
                : ''}
              .
            </span>
          </div>
          <button
            type="button"
            onClick={() => setLowStockOnly(true)}
            className="shrink-0 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-700"
          >
            View Low Stock Only
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {success}
          </span>
          <button type="button" onClick={() => setSuccess('')}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by SKU, product name, or brand…"
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
        >
          <option value="">All categories</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => setLowStockOnly((v) => !v)}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition ${
            lowStockOnly
              ? 'border-amber-400 bg-amber-100 text-amber-900'
              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <AlertTriangle className="h-4 w-4" />
          Low stock
        </button>
        {canManage && (
          <label className="flex items-center gap-2 whitespace-nowrap px-1 text-xs font-medium text-slate-600">
            <input
              type="checkbox"
              checked={includeInactive}
              onChange={(e) => setIncludeInactive(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-amber-500 focus:ring-amber-500"
            />
            Show inactive
          </label>
        )}
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3.5">SKU</th>
                <th className="px-4 py-3.5">Product</th>
                <th className="px-4 py-3.5">Category</th>
                <th className="px-4 py-3.5 text-right">Price</th>
                <th className="px-4 py-3.5 text-right">Stock / Min</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin text-amber-500" />
                  </td>
                </tr>
              ) : products.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-slate-500">
                    <Package className="mx-auto mb-2 h-8 w-8 text-slate-300" />
                    No products match the current filter.
                  </td>
                </tr>
              ) : (
                products.map((p) => (
                  <tr
                    key={p.id}
                    className={`hover:bg-slate-50/80 ${!p.isActive ? 'opacity-60' : ''}`}
                  >
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs font-semibold text-slate-700">
                      {p.sku}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-slate-900">{p.name}</div>
                      {p.brand && <div className="text-xs text-slate-500">{p.brand}</div>}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-600">
                      {p.category}
                    </td>
                    <td className="tabular-nums whitespace-nowrap px-4 py-3.5 text-right font-medium text-slate-900">
                      {formatCurrency(p.price)}
                      <span className="ml-1 text-xs font-normal text-slate-400">/{p.unit}</span>
                    </td>
                    <td className="tabular-nums whitespace-nowrap px-4 py-3.5 text-right">
                      <span
                        className={`font-bold ${
                          p.isOutOfStock
                            ? 'text-rose-700'
                            : p.isLowStock
                              ? 'text-amber-700'
                              : 'text-slate-900'
                        }`}
                      >
                        {p.quantity}
                      </span>
                      <span className="text-xs text-slate-400">
                        {' '}
                        / {p.minStock} {p.unit}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      {!p.isActive ? (
                        <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-500">
                          Inactive
                        </span>
                      ) : p.isOutOfStock ? (
                        <span className="inline-flex rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
                          Out of Stock
                        </span>
                      ) : p.isLowStock ? (
                        <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                          Low Stock
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                          In Stock
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        {canManage && p.isActive && (
                          <button
                            type="button"
                            onClick={() => openAdjustModal(p)}
                            title="Adjust stock"
                            className="rounded-lg p-1.5 text-amber-600 transition hover:bg-amber-50 hover:text-amber-800"
                          >
                            <SlidersHorizontal className="h-4 w-4" />
                          </button>
                        )}
                        <Link
                          to={`/stock-movements?productId=${p.id}`}
                          title="View stock history"
                          className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                        >
                          <History className="h-4 w-4" />
                        </Link>
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => openEditModal(p)}
                            title="Edit product"
                            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                        )}
                        {isAdmin && p.isActive && (
                          <button
                            type="button"
                            onClick={() => handleDeactivate(p)}
                            title="Deactivate product"
                            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Product Modal */}
      {productModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                {editingProduct ? 'Edit Product' : 'Add Product'}
              </h2>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="mb-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSaveProduct} className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    SKU *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.sku}
                    onChange={(e) => setForm({ ...form, sku: e.target.value })}
                    placeholder="e.g. EL-WIR-40"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Brand
                  </label>
                  <input
                    type="text"
                    value={form.brand}
                    onChange={(e) => setForm({ ...form, brand: e.target.value })}
                    placeholder="e.g. Havells"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Product Name *
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. FR PVC Copper Wire 4.0 sq mm"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Category *
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  >
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Unit *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.unit}
                    onChange={(e) => setForm({ ...form, unit: e.target.value })}
                    placeholder="pcs, coil, pack, box…"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Price (₹) *
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    {editingProduct ? 'Current Qty' : 'Opening Qty'}
                  </label>
                  <input
                    type="number"
                    required={!editingProduct}
                    disabled={Boolean(editingProduct)}
                    min="0"
                    step="1"
                    value={form.quantity}
                    onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20 disabled:bg-slate-100 disabled:text-slate-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Min Stock *
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="1"
                    value={form.minStock}
                    onChange={(e) => setForm({ ...form, minStock: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>
              </div>

              {editingProduct && (
                <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  To change stock quantity, use the <strong>Adjust Stock</strong> action so every
                  change is logged in Stock Movement History.
                </p>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                />
              </div>

              {editingProduct && (
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                    className="h-4 w-4 rounded border-slate-300 text-amber-500 focus:ring-amber-500"
                  />
                  Product is active
                </label>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setProductModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  {editingProduct ? 'Save Changes' : 'Create Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Adjust Stock Modal */}
      {adjustTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Adjust Stock</h2>
                <p className="text-xs text-slate-500">
                  <span className="font-mono font-semibold">{adjustTarget.sku}</span> ·{' '}
                  {adjustTarget.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {adjustError && (
              <div className="mb-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{adjustError}</span>
              </div>
            )}

            <form onSubmit={handleAdjustStock} className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setAdjustForm({ ...adjustForm, direction: 'in' })}
                  className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-semibold transition ${
                    adjustForm.direction === 'in'
                      ? 'border-emerald-400 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <ArrowUpCircle className="h-4 w-4" />
                  Stock In (+)
                </button>
                <button
                  type="button"
                  onClick={() => setAdjustForm({ ...adjustForm, direction: 'out' })}
                  className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-semibold transition ${
                    adjustForm.direction === 'out'
                      ? 'border-rose-400 bg-rose-50 text-rose-800'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <ArrowDownCircle className="h-4 w-4" />
                  Stock Out (−)
                </button>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Quantity ({adjustTarget.unit}) *
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  step="1"
                  value={adjustForm.amount}
                  onChange={(e) => setAdjustForm({ ...adjustForm, amount: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                />
              </div>

              <div
                className={`rounded-lg border px-3 py-2.5 text-xs ${
                  previewNewQty < 0
                    ? 'border-rose-200 bg-rose-50 text-rose-700'
                    : 'border-slate-200 bg-slate-50 text-slate-700'
                }`}
              >
                Current: <strong>{adjustTarget.quantity}</strong> → After adjustment:{' '}
                <strong className={previewNewQty < 0 ? 'text-rose-700' : 'text-slate-900'}>
                  {previewNewQty} {adjustTarget.unit}
                </strong>
                {previewNewQty < 0 && ' (blocked — stock cannot go below zero)'}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Reason / Note *
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={adjustForm.note}
                  onChange={(e) => setAdjustForm({ ...adjustForm, note: e.target.value })}
                  placeholder="e.g. Damaged coil written off, physical count correction"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAdjustTarget(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={adjusting || previewNewQty < 0}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {adjusting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Confirm Adjustment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

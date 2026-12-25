import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  Trash2,
  Search,
  ReceiptText,
  Printer,
  AlertCircle,
  Loader2,
  ShoppingCart,
  History,
} from 'lucide-react';
import { apiRequest } from '../api/client.js';

const formatCurrency = (val) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(val || 0);

const PAYMENT_LABELS = {
  cash: 'Cash',
  upi: 'UPI',
  card: 'Card',
  bank_transfer: 'Bank Transfer',
};

const TAX_OPTIONS = [0, 5, 12, 18, 28];

export function SalesPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState('new'); // 'new' | 'history'

  // Catalog for picker
  const [products, setProducts] = useState([]);
  const [productQuery, setProductQuery] = useState('');
  const [loadingProducts, setLoadingProducts] = useState(true);

  // Invoice builder state
  const [customerName, setCustomerName] = useState('Walk-in Customer');
  const [customerPhone, setCustomerPhone] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [taxRate, setTaxRate] = useState(18);
  const [discountAmount, setDiscountAmount] = useState('0');
  const [notes, setNotes] = useState('');
  const [cart, setCart] = useState([]); // [{ product, quantity }]
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // History state
  const [sales, setSales] = useState([]);
  const [historySearch, setHistorySearch] = useState('');
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState('');

  const loadProducts = useCallback(async () => {
    setLoadingProducts(true);
    try {
      const data = await apiRequest('/products');
      setProducts(data.products || []);
    } catch {
      setProducts([]);
    } finally {
      setLoadingProducts(false);
    }
  }, []);

  const loadSales = useCallback(async () => {
    setLoadingHistory(true);
    setHistoryError('');
    try {
      const params = new URLSearchParams();
      if (historySearch.trim()) params.set('search', historySearch.trim());
      const qs = params.toString();
      const data = await apiRequest(`/sales${qs ? `?${qs}` : ''}`);
      setSales(data.sales || []);
    } catch (err) {
      setHistoryError(err.message || 'Failed to load sales history');
    } finally {
      setLoadingHistory(false);
    }
  }, [historySearch]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    if (tab === 'history') {
      const timer = setTimeout(loadSales, 200);
      return () => clearTimeout(timer);
    }
  }, [tab, loadSales]);

  const filteredProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.brand || '').toLowerCase().includes(q)
    );
  }, [products, productQuery]);

  const addToCart = (product) => {
    setError('');
    if (product.quantity <= 0) return;
    setCart((prev) => {
      const existing = prev.find((line) => line.product.id === product.id);
      if (existing) {
        if (existing.quantity >= product.quantity) return prev;
        return prev.map((line) =>
          line.product.id === product.id
            ? { ...line, quantity: line.quantity + 1 }
            : line
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const updateCartQty = (productId, nextQty) => {
    const parsed = parseInt(nextQty, 10);
    setCart((prev) =>
      prev.map((line) => {
        if (line.product.id !== productId) return line;
        if (Number.isNaN(parsed) || parsed < 1) return { ...line, quantity: 1 };
        const clamped = Math.min(parsed, line.product.quantity);
        return { ...line, quantity: clamped };
      })
    );
  };

  const removeFromCart = (productId) => {
    setCart((prev) => prev.filter((line) => line.product.id !== productId));
  };

  // Preview only — server always recalculates authoritative totals from DB prices
  const subtotalPreview = useMemo(
    () => cart.reduce((sum, line) => sum + line.product.price * line.quantity, 0),
    [cart]
  );
  const discountPreview = Math.max(0, Number(discountAmount) || 0);
  const taxablePreview = Math.max(0, subtotalPreview - discountPreview);
  const taxPreview = (taxablePreview * taxRate) / 100;
  const grandTotalPreview = taxablePreview + taxPreview;

  const handleSubmitSale = async (e) => {
    e.preventDefault();
    setError('');

    if (cart.length === 0) {
      setError('Add at least one product to the invoice.');
      return;
    }

    if (discountPreview > subtotalPreview) {
      setError('Discount cannot exceed subtotal.');
      return;
    }

    setSubmitting(true);
    try {
      const data = await apiRequest('/sales', {
        method: 'POST',
        body: {
          customerName: customerName.trim() || 'Walk-in Customer',
          customerPhone: customerPhone.trim(),
          items: cart.map((line) => ({
            productId: line.product.id,
            quantity: line.quantity,
          })),
          discountAmount: discountPreview,
          taxRate: Number(taxRate),
          paymentMethod,
          notes: notes.trim(),
        },
      });
      navigate(`/sales/${data.sale.id}`, { state: { justCreated: true } });
    } catch (err) {
      setError(err.message || 'Failed to complete sale');
      await loadProducts();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Sales &amp; Billing
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Create multi-item printable invoices with server-calculated totals and transactional
            stock deduction.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
          <button
            type="button"
            onClick={() => setTab('new')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
              tab === 'new'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <ShoppingCart className="h-4 w-4" />
            New Sale
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
              tab === 'history'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <History className="h-4 w-4" />
            Invoices
          </button>
        </div>
      </div>

      {tab === 'new' ? (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Product Picker */}
          <div className="space-y-4 lg:col-span-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <h2 className="mb-3 text-sm font-bold text-slate-900">Add Products</h2>
              <div className="relative mb-3">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={productQuery}
                  onChange={(e) => setProductQuery(e.target.value)}
                  placeholder="Search SKU, name, or brand…"
                  className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                />
              </div>

              <div className="max-h-[480px] space-y-2 overflow-y-auto pr-1">
                {loadingProducts ? (
                  <div className="py-10 text-center">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin text-amber-500" />
                  </div>
                ) : filteredProducts.length === 0 ? (
                  <div className="py-10 text-center text-sm text-slate-500">
                    No matching products found.
                  </div>
                ) : (
                  filteredProducts.map((p) => {
                    const outOfStock = p.quantity <= 0;
                    const inCart = cart.find((l) => l.product.id === p.id);
                    const maxedOut = inCart && inCart.quantity >= p.quantity;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        disabled={outOfStock || maxedOut}
                        onClick={() => addToCart(p)}
                        className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-left transition hover:border-amber-400 hover:bg-amber-50/40 disabled:opacity-50 disabled:hover:border-slate-200 disabled:hover:bg-white"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] font-semibold text-slate-500">
                              {p.sku}
                            </span>
                            {outOfStock ? (
                              <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">
                                Out of stock
                              </span>
                            ) : (
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                  p.isLowStock
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-emerald-50 text-emerald-700'
                                }`}
                              >
                                {p.quantity} {p.unit} left
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 truncate text-sm font-semibold text-slate-900">
                            {p.name}
                          </div>
                          <div className="tabular-nums text-xs font-medium text-slate-600">
                            {formatCurrency(p.price)} / {p.unit}
                          </div>
                        </div>
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white">
                          <Plus className="h-4 w-4" />
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Invoice Builder */}
          <form onSubmit={handleSubmitSale} className="space-y-4 lg:col-span-7">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-900">
                <ReceiptText className="h-4 w-4 text-amber-600" />
                Invoice Details
              </h2>

              {error && (
                <div
                  role="alert"
                  className="mb-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Customer Name
                  </label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Walk-in Customer"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Phone (optional)
                  </label>
                  <input
                    type="text"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="98XXXXXXXX"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Payment Method
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  >
                    <option value="cash">Cash</option>
                    <option value="upi">UPI</option>
                    <option value="card">Card</option>
                    <option value="bank_transfer">Bank Transfer</option>
                  </select>
                </div>
              </div>

              {/* Cart Items */}
              <div className="overflow-hidden rounded-xl border border-slate-200">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-3 py-2.5">Item</th>
                      <th className="px-3 py-2.5 text-right">Price</th>
                      <th className="px-3 py-2.5 text-center">Qty</th>
                      <th className="px-3 py-2.5 text-right">Total</th>
                      <th className="w-10 px-2 py-2.5" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {cart.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-3 py-8 text-center text-xs text-slate-500">
                          Click products on the left to add them to this invoice.
                        </td>
                      </tr>
                    ) : (
                      cart.map(({ product, quantity }) => (
                        <tr key={product.id}>
                          <td className="px-3 py-2.5">
                            <div className="font-semibold text-slate-900">{product.name}</div>
                            <div className="font-mono text-[11px] text-slate-500">
                              {product.sku} · max {product.quantity} {product.unit}
                            </div>
                          </td>
                          <td className="tabular-nums whitespace-nowrap px-3 py-2.5 text-right text-xs text-slate-600">
                            {formatCurrency(product.price)}
                          </td>
                          <td className="px-3 py-2.5 text-center">
                            <input
                              type="number"
                              min="1"
                              max={product.quantity}
                              step="1"
                              value={quantity}
                              onChange={(e) => updateCartQty(product.id, e.target.value)}
                              className="tabular-nums w-16 rounded-lg border border-slate-300 px-2 py-1 text-center text-sm focus:border-amber-500 focus:outline-none"
                            />
                          </td>
                          <td className="tabular-nums whitespace-nowrap px-3 py-2.5 text-right font-semibold text-slate-900">
                            {formatCurrency(product.price * quantity)}
                          </td>
                          <td className="px-2 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => removeFromCart(product.id)}
                              className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Totals & Notes */}
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Discount (₹)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={discountAmount}
                        onChange={(e) => setDiscountAmount(e.target.value)}
                        className="tabular-nums w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        GST / Tax (%)
                      </label>
                      <select
                        value={taxRate}
                        onChange={(e) => setTaxRate(Number(e.target.value))}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                      >
                        {TAX_OPTIONS.map((rate) => (
                          <option key={rate} value={rate}>
                            {rate}%
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Notes (optional)
                    </label>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Warranty or site delivery notes…"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
                  <div className="flex justify-between text-slate-600">
                    <span>Subtotal</span>
                    <span className="tabular-nums font-medium">
                      {formatCurrency(subtotalPreview)}
                    </span>
                  </div>
                  <div className="mt-1.5 flex justify-between text-slate-600">
                    <span>Discount</span>
                    <span className="tabular-nums font-medium text-emerald-700">
                      −{formatCurrency(discountPreview)}
                    </span>
                  </div>
                  <div className="mt-1.5 flex justify-between text-slate-600">
                    <span>Tax ({taxRate}%)</span>
                    <span className="tabular-nums font-medium">
                      {formatCurrency(taxPreview)}
                    </span>
                  </div>
                  <div className="mt-3 flex justify-between border-t border-slate-200 pt-3 text-base font-bold text-slate-900">
                    <span>Estimated Total</span>
                    <span className="tabular-nums">{formatCurrency(grandTotalPreview)}</span>
                  </div>
                  <p className="mt-2 text-[11px] text-slate-500">
                    Final prices and totals are recalculated on the server inside a MongoDB
                    transaction.
                  </p>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || cart.length === 0}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-3 text-sm font-bold text-slate-950 transition hover:bg-amber-400 disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Processing transaction…
                  </>
                ) : (
                  <>
                    <Printer className="h-4 w-4" />
                    Complete Sale &amp; Open Invoice
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Search by invoice #, customer name, or phone…"
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
            </div>
          </div>

          {historyError && (
            <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{historyError}</span>
            </div>
          )}

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3.5">Invoice #</th>
                    <th className="px-4 py-3.5">Date</th>
                    <th className="px-4 py-3.5">Customer</th>
                    <th className="px-4 py-3.5 text-center">Items</th>
                    <th className="px-4 py-3.5">Payment</th>
                    <th className="px-4 py-3.5 text-right">Total</th>
                    <th className="px-4 py-3.5">Cashier</th>
                    <th className="px-4 py-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingHistory ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-12 text-center">
                        <Loader2 className="mx-auto h-5 w-5 animate-spin text-amber-500" />
                      </td>
                    </tr>
                  ) : sales.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-12 text-center text-slate-500">
                        No sales invoices recorded yet.
                      </td>
                    </tr>
                  ) : (
                    sales.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50/80">
                        <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs font-bold text-slate-900">
                          {s.invoiceNumber}
                        </td>
                        <td className="tabular-nums whitespace-nowrap px-4 py-3.5 text-xs text-slate-500">
                          {new Date(s.createdAt).toLocaleString()}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="font-medium text-slate-900">{s.customerName}</div>
                          {s.customerPhone && (
                            <div className="text-xs text-slate-500">{s.customerPhone}</div>
                          )}
                        </td>
                        <td className="tabular-nums px-4 py-3.5 text-center text-xs text-slate-600">
                          {s.items.reduce((sum, i) => sum + i.quantity, 0)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-600">
                          {PAYMENT_LABELS[s.paymentMethod] || s.paymentMethod}
                        </td>
                        <td className="tabular-nums whitespace-nowrap px-4 py-3.5 text-right font-bold text-slate-900">
                          {formatCurrency(s.grandTotal)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-600">
                          {s.createdBy?.name || '—'}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => navigate(`/sales/${s.id}`)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            View / Print
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

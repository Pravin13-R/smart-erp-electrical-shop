import { useCallback, useEffect, useState } from 'react';
import {
  Truck,
  ClipboardList,
  Plus,
  Search,
  Pencil,
  Trash2,
  CheckCircle2,
  PackageCheck,
  X,
  Loader2,
  AlertCircle,
  Clock,
} from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';

const formatCurrency = (val) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(val || 0);

const STATUS_BADGE = {
  pending: {
    label: 'Pending',
    cls: 'bg-amber-50 text-amber-800 border-amber-200',
    icon: Clock,
  },
  approved: {
    label: 'Approved',
    cls: 'bg-sky-50 text-sky-800 border-sky-200',
    icon: CheckCircle2,
  },
  received: {
    label: 'Received',
    cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    icon: PackageCheck,
  },
};

const EMPTY_SUPPLIER = {
  name: '',
  contactPerson: '',
  phone: '',
  email: '',
  address: '',
  gstNumber: '',
  notes: '',
};

export function PurchasesPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [tab, setTab] = useState('orders'); // 'orders' | 'suppliers'
  const [suppliers, setSuppliers] = useState([]);
  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [supplierSearch, setSupplierSearch] = useState('');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [actionBusyId, setActionBusyId] = useState('');

  // Supplier modal
  const [supplierModalOpen, setSupplierModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState(null);
  const [supplierForm, setSupplierForm] = useState(EMPTY_SUPPLIER);
  const [supplierFormError, setSupplierFormError] = useState('');
  const [savingSupplier, setSavingSupplier] = useState(false);

  // PO modal
  const [poModalOpen, setPoModalOpen] = useState(false);
  const [poForm, setPoForm] = useState({
    supplierId: '',
    expectedDate: '',
    notes: '',
    items: [{ productId: '', quantity: '10', unitCost: '' }],
  });
  const [poFormError, setPoFormError] = useState('');
  const [savingPo, setSavingPo] = useState(false);

  const loadSuppliers = useCallback(async () => {
    const params = new URLSearchParams();
    if (supplierSearch.trim()) params.set('search', supplierSearch.trim());
    const qs = params.toString();
    const data = await apiRequest(`/suppliers${qs ? `?${qs}` : ''}`);
    setSuppliers(data.suppliers || []);
  }, [supplierSearch]);

  const loadOrders = useCallback(async () => {
    const params = new URLSearchParams();
    if (statusFilter) params.set('status', statusFilter);
    const qs = params.toString();
    const data = await apiRequest(`/purchase-orders${qs ? `?${qs}` : ''}`);
    setOrders(data.purchaseOrders || []);
  }, [statusFilter]);

  const loadProducts = useCallback(async () => {
    const data = await apiRequest('/products');
    setProducts(data.products || []);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    loadProducts()
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load products');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadProducts]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadSuppliers().catch((err) => setError(err.message || 'Failed to load suppliers'));
    }, 200);
    return () => clearTimeout(timer);
  }, [loadSuppliers]);

  useEffect(() => {
    loadOrders().catch((err) => setError(err.message || 'Failed to load purchase orders'));
  }, [loadOrders]);

  const openAddSupplier = () => {
    setEditingSupplier(null);
    setSupplierForm(EMPTY_SUPPLIER);
    setSupplierFormError('');
    setSupplierModalOpen(true);
  };

  const openEditSupplier = (s) => {
    setEditingSupplier(s);
    setSupplierForm({
      name: s.name,
      contactPerson: s.contactPerson || '',
      phone: s.phone,
      email: s.email || '',
      address: s.address || '',
      gstNumber: s.gstNumber || '',
      notes: s.notes || '',
    });
    setSupplierFormError('');
    setSupplierModalOpen(true);
  };

  const handleSaveSupplier = async (e) => {
    e.preventDefault();
    setSupplierFormError('');
    setSavingSupplier(true);
    try {
      if (editingSupplier) {
        await apiRequest(`/suppliers/${editingSupplier.id}`, {
          method: 'PATCH',
          body: supplierForm,
        });
        setSuccess(`Updated supplier "${supplierForm.name}"`);
      } else {
        await apiRequest('/suppliers', { method: 'POST', body: supplierForm });
        setSuccess(`Added supplier "${supplierForm.name}"`);
      }
      setSupplierModalOpen(false);
      await loadSuppliers();
    } catch (err) {
      const detail = err.details?.map((d) => `${d.field}: ${d.message}`).join('; ');
      setSupplierFormError(detail || err.message || 'Failed to save supplier');
    } finally {
      setSavingSupplier(false);
    }
  };

  const handleDeactivateSupplier = async (s) => {
    if (!window.confirm(`Deactivate supplier "${s.name}"?`)) return;
    setError('');
    setSuccess('');
    try {
      await apiRequest(`/suppliers/${s.id}`, { method: 'DELETE' });
      setSuccess(`Deactivated supplier "${s.name}"`);
      await loadSuppliers();
    } catch (err) {
      setError(err.message || 'Failed to deactivate supplier');
    }
  };

  const openNewPoModal = () => {
    setPoForm({
      supplierId: suppliers[0]?.id || '',
      expectedDate: '',
      notes: '',
      items: [
        {
          productId: products[0]?.id || '',
          quantity: '10',
          unitCost: products[0] ? String(Math.round(products[0].price * 0.78)) : '',
        },
      ],
    });
    setPoFormError('');
    setPoModalOpen(true);
  };

  const addPoLine = () => {
    setPoForm((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          productId: products[0]?.id || '',
          quantity: '10',
          unitCost: products[0] ? String(Math.round(products[0].price * 0.78)) : '',
        },
      ],
    }));
  };

  const updatePoLine = (idx, field, value) => {
    setPoForm((prev) => ({
      ...prev,
      items: prev.items.map((line, i) => {
        if (i !== idx) return line;
        if (field === 'productId') {
          const prod = products.find((p) => p.id === value);
          return {
            ...line,
            productId: value,
            unitCost: prod ? String(Math.round(prod.price * 0.78)) : line.unitCost,
          };
        }
        return { ...line, [field]: value };
      }),
    }));
  };

  const removePoLine = (idx) => {
    setPoForm((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== idx),
    }));
  };

  const handleCreatePo = async (e) => {
    e.preventDefault();
    setPoFormError('');
    if (!poForm.supplierId) {
      setPoFormError('Select a supplier.');
      return;
    }
    const validItems = poForm.items.filter((i) => i.productId && Number(i.quantity) > 0);
    if (validItems.length === 0) {
      setPoFormError('Add at least one valid product line.');
      return;
    }
    setSavingPo(true);
    try {
      const data = await apiRequest('/purchase-orders', {
        method: 'POST',
        body: {
          supplierId: poForm.supplierId,
          expectedDate: poForm.expectedDate || undefined,
          notes: poForm.notes.trim(),
          items: validItems.map((i) => ({
            productId: i.productId,
            quantity: Number(i.quantity),
            unitCost: Number(i.unitCost || 0),
          })),
        },
      });
      setSuccess(`Created purchase order ${data.purchaseOrder.poNumber} (pending approval)`);
      setPoModalOpen(false);
      await loadOrders();
    } catch (err) {
      const detail = err.details?.map((d) => `${d.field}: ${d.message}`).join('; ');
      setPoFormError(detail || err.message || 'Failed to create purchase order');
    } finally {
      setSavingPo(false);
    }
  };

  const handleApprove = async (po) => {
    setError('');
    setSuccess('');
    setActionBusyId(po.id);
    try {
      await apiRequest(`/purchase-orders/${po.id}/approve`, { method: 'POST' });
      setSuccess(`Approved ${po.poNumber}`);
      await loadOrders();
    } catch (err) {
      setError(err.message || 'Failed to approve purchase order');
    } finally {
      setActionBusyId('');
    }
  };

  const handleReceive = async (po) => {
    if (
      !window.confirm(
        `Mark ${po.poNumber} as received and add its quantities to stock? This can only be done once.`
      )
    ) {
      return;
    }
    setError('');
    setSuccess('');
    setActionBusyId(po.id);
    try {
      await apiRequest(`/purchase-orders/${po.id}/receive`, { method: 'POST' });
      setSuccess(`Received ${po.poNumber} — stock updated and logged in Stock History`);
      await Promise.all([loadOrders(), loadProducts()]);
    } catch (err) {
      setError(err.message || 'Failed to receive purchase order');
    } finally {
      setActionBusyId('');
    }
  };

  const poPreviewTotal = poForm.items.reduce(
    (sum, i) => sum + (Number(i.quantity) || 0) * (Number(i.unitCost) || 0),
    0
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Suppliers &amp; Purchase Orders
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Workflow: <strong>pending → approved → received</strong>. Receiving runs in a MongoDB
            transaction and adds stock once only.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
          <button
            type="button"
            onClick={() => setTab('orders')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
              tab === 'orders'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <ClipboardList className="h-4 w-4" />
            Purchase Orders
          </button>
          <button
            type="button"
            onClick={() => setTab('suppliers')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
              tab === 'suppliers'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Truck className="h-4 w-4" />
            Suppliers
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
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

      {tab === 'orders' ? (
        <div className="space-y-4">
          <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center">
            <div className="flex flex-wrap gap-2">
              {['', 'pending', 'approved', 'received'].map((st) => (
                <button
                  key={st || 'all'}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition ${
                    statusFilter === st
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {st || 'All Orders'}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={suppliers.length === 0 || products.length === 0}
              onClick={openNewPoModal}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              New Purchase Order
            </button>
          </div>

          <div className="space-y-3">
            {loading ? (
              <div className="rounded-2xl border border-slate-200 bg-white py-12 text-center">
                <Loader2 className="mx-auto h-5 w-5 animate-spin text-amber-500" />
              </div>
            ) : orders.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white py-12 text-center text-sm text-slate-500">
                No purchase orders found.
              </div>
            ) : (
              orders.map((po) => {
                const badge = STATUS_BADGE[po.status] || STATUS_BADGE.pending;
                const Icon = badge.icon;
                const busy = actionBusyId === po.id;
                return (
                  <div
                    key={po.id}
                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                  >
                    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                      <div>
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="font-mono text-sm font-bold text-slate-900">
                            {po.poNumber}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge.cls}`}
                          >
                            <Icon className="h-3.5 w-3.5" />
                            {badge.label}
                          </span>
                        </div>
                        <div className="mt-1 text-sm text-slate-700">
                          Supplier:{' '}
                          <span className="font-semibold">
                            {po.supplier?.name || 'Unknown'}
                          </span>
                          {po.expectedDate && (
                            <span className="ml-3 text-xs text-slate-500">
                              Expected: {new Date(po.expectedDate).toLocaleDateString()}
                            </span>
                          )}
                        </div>
                        <div className="mt-1 text-xs text-slate-500">
                          Created by {po.createdBy?.name || '—'} on{' '}
                          {new Date(po.createdAt).toLocaleDateString()}
                          {po.approvedBy && ` · Approved by ${po.approvedBy.name}`}
                          {po.receivedBy && ` · Received by ${po.receivedBy.name}`}
                        </div>
                      </div>

                      <div className="flex flex-col items-start gap-2 sm:items-end">
                        <div className="tabular-nums text-lg font-bold text-slate-900">
                          {formatCurrency(po.totalAmount)}
                        </div>
                        <div className="flex gap-2">
                          {po.status === 'pending' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleApprove(po)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-sky-700 disabled:opacity-50"
                            >
                              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                              Approve PO
                            </button>
                          )}
                          {po.status === 'approved' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleReceive(po)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                            >
                              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                              <PackageCheck className="h-3.5 w-3.5" />
                              Receive into Stock
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 overflow-x-auto rounded-xl border border-slate-100">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
                          <tr>
                            <th className="px-3 py-2">SKU / Item</th>
                            <th className="px-3 py-2 text-right">Qty</th>
                            <th className="px-3 py-2 text-right">Unit Cost</th>
                            <th className="px-3 py-2 text-right">Line Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {po.items.map((item) => (
                            <tr key={item.sku}>
                              <td className="px-3 py-2">
                                <span className="font-mono font-semibold text-slate-600">
                                  {item.sku}
                                </span>{' '}
                                <span className="text-slate-800">{item.name}</span>
                              </td>
                              <td className="tabular-nums px-3 py-2 text-right text-slate-700">
                                {item.quantity} {item.unit}
                              </td>
                              <td className="tabular-nums px-3 py-2 text-right text-slate-700">
                                {formatCurrency(item.unitCost)}
                              </td>
                              <td className="tabular-nums px-3 py-2 text-right font-semibold text-slate-900">
                                {formatCurrency(item.lineTotal)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={supplierSearch}
                onChange={(e) => setSupplierSearch(e.target.value)}
                placeholder="Search suppliers…"
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
            </div>
            <button
              type="button"
              onClick={openAddSupplier}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" />
              Add Supplier
            </button>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {suppliers.length === 0 ? (
              <div className="col-span-full rounded-2xl border border-slate-200 bg-white py-12 text-center text-sm text-slate-500">
                No suppliers found.
              </div>
            ) : (
              suppliers.map((s) => (
                <div
                  key={s.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-bold text-slate-900">{s.name}</h3>
                      {s.contactPerson && (
                        <p className="text-xs text-slate-500">Contact: {s.contactPerson}</p>
                      )}
                    </div>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => openEditSupplier(s)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => handleDeactivateSupplier(s)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="mt-3 space-y-1 text-xs text-slate-600">
                    <div>Phone: {s.phone}</div>
                    {s.email && <div>Email: {s.email}</div>}
                    {s.gstNumber && (
                      <div>
                        GSTIN: <span className="font-mono font-semibold">{s.gstNumber}</span>
                      </div>
                    )}
                    {s.address && <div>{s.address}</div>}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Supplier Modal */}
      {supplierModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                {editingSupplier ? 'Edit Supplier' : 'Add Supplier'}
              </h2>
              <button
                type="button"
                onClick={() => setSupplierModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {supplierFormError && (
              <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {supplierFormError}
              </div>
            )}
            <form onSubmit={handleSaveSupplier} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Supplier Name *
                </label>
                <input
                  required
                  value={supplierForm.name}
                  onChange={(e) => setSupplierForm({ ...supplierForm, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Contact Person
                  </label>
                  <input
                    value={supplierForm.contactPerson}
                    onChange={(e) =>
                      setSupplierForm({ ...supplierForm, contactPerson: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Phone *
                  </label>
                  <input
                    required
                    value={supplierForm.phone}
                    onChange={(e) => setSupplierForm({ ...supplierForm, phone: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Email
                  </label>
                  <input
                    type="email"
                    value={supplierForm.email}
                    onChange={(e) => setSupplierForm({ ...supplierForm, email: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    GST Number
                  </label>
                  <input
                    value={supplierForm.gstNumber}
                    onChange={(e) =>
                      setSupplierForm({ ...supplierForm, gstNumber: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Address
                </label>
                <input
                  value={supplierForm.address}
                  onChange={(e) =>
                    setSupplierForm({ ...supplierForm, address: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSupplierModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingSupplier}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {savingSupplier && <Loader2 className="h-4 w-4 animate-spin" />}
                  Save Supplier
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New PO Modal */}
      {poModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Create Purchase Order</h2>
              <button
                type="button"
                onClick={() => setPoModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {poFormError && (
              <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {poFormError}
              </div>
            )}
            <form onSubmit={handleCreatePo} className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Supplier *
                  </label>
                  <select
                    required
                    value={poForm.supplierId}
                    onChange={(e) => setPoForm({ ...poForm, supplierId: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Expected Delivery Date
                  </label>
                  <input
                    type="date"
                    value={poForm.expectedDate}
                    onChange={(e) => setPoForm({ ...poForm, expectedDate: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">Order Items *</label>
                  <button
                    type="button"
                    onClick={addPoLine}
                    className="text-xs font-semibold text-amber-700 hover:underline"
                  >
                    + Add Line
                  </button>
                </div>
                {poForm.items.map((line, idx) => (
                  <div key={idx} className="grid grid-cols-12 items-center gap-2">
                    <select
                      value={line.productId}
                      onChange={(e) => updatePoLine(idx, 'productId', e.target.value)}
                      className="col-span-6 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.sku} — {p.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      required
                      placeholder="Qty"
                      value={line.quantity}
                      onChange={(e) => updatePoLine(idx, 'quantity', e.target.value)}
                      className="tabular-nums col-span-2 rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                    />
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      placeholder="Cost ₹"
                      value={line.unitCost}
                      onChange={(e) => updatePoLine(idx, 'unitCost', e.target.value)}
                      className="tabular-nums col-span-3 rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                    />
                    <button
                      type="button"
                      disabled={poForm.items.length === 1}
                      onClick={() => removePoLine(idx)}
                      className="col-span-1 flex justify-center text-slate-400 hover:text-rose-600 disabled:opacity-30"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Notes</label>
                <input
                  value={poForm.notes}
                  onChange={(e) => setPoForm({ ...poForm, notes: e.target.value })}
                  placeholder="Optional reference or delivery terms"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
                <span className="text-slate-600">Estimated PO Total (server recalculates)</span>
                <span className="tabular-nums font-bold text-slate-900">
                  {formatCurrency(poPreviewTotal)}
                </span>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPoModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingPo}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {savingPo && <Loader2 className="h-4 w-4 animate-spin" />}
                  Create Pending PO
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

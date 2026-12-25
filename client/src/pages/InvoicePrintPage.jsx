import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Printer,
  Zap,
  Loader2,
  AlertCircle,
  CheckCircle2,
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

export function InvoicePrintPage() {
  const { id } = useParams();
  const location = useLocation();
  const justCreated = Boolean(location.state?.justCreated);

  const [sale, setSale] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    apiRequest(`/sales/${id}`)
      .then((data) => setSale(data.sale))
      .catch((err) => setError(err.message || 'Invoice not found'))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-6 w-6 animate-spin text-amber-500" />
      </div>
    );
  }

  if (error || !sale) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-rose-200 bg-white p-8 text-center">
        <AlertCircle className="mx-auto mb-3 h-8 w-8 text-rose-500" />
        <h2 className="text-lg font-bold text-slate-900">Unable to load invoice</h2>
        <p className="mt-1 text-sm text-slate-600">{error || 'Not found'}</p>
        <Link
          to="/sales"
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Sales
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {/* Toolbar (hidden when printing) */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          to="/sales"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Sales
        </Link>
        <div className="flex items-center gap-2">
          <Link
            to="/sales"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            New Sale
          </Link>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            <Printer className="h-4 w-4" />
            Print Invoice
          </button>
        </div>
      </div>

      {justCreated && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 print:hidden">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>
            Sale recorded atomically — stock deducted and logged in Stock Movement History.
          </span>
        </div>
      )}

      {/* Printable Invoice Sheet */}
      <article className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm print:rounded-none print:border-0 print:p-0 print:shadow-none">
        <div className="flex flex-col justify-between gap-6 border-b border-slate-200 pb-6 sm:flex-row">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-slate-950">
              <Zap className="h-6 w-6 fill-current" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900">
                Smart ERP Electrical Shop
              </h1>
              <p className="text-xs text-slate-500">
                Retail Tax Invoice · Electrical Wires, Switches, MCBs &amp; Lighting
              </p>
            </div>
          </div>

          <div className="sm:text-right">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Invoice Number
            </div>
            <div className="font-mono text-lg font-bold text-slate-900">
              {sale.invoiceNumber}
            </div>
            <div className="tabular-nums mt-0.5 text-xs text-slate-500">
              {new Date(sale.createdAt).toLocaleString()}
            </div>
          </div>
        </div>

        <div className="grid gap-4 border-b border-slate-200 py-5 text-sm sm:grid-cols-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Billed To
            </div>
            <div className="mt-1 font-semibold text-slate-900">{sale.customerName}</div>
            {sale.customerPhone && (
              <div className="text-xs text-slate-600">{sale.customerPhone}</div>
            )}
          </div>
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Payment Method
            </div>
            <div className="mt-1 font-semibold text-slate-900">
              {PAYMENT_LABELS[sale.paymentMethod] || sale.paymentMethod}
            </div>
          </div>
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Issued By
            </div>
            <div className="mt-1 font-semibold text-slate-900">
              {sale.createdBy?.name || 'Staff'}
            </div>
          </div>
        </div>

        <div className="py-5">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-2.5">#</th>
                <th className="py-2.5">SKU / Item</th>
                <th className="py-2.5 text-right">Qty</th>
                <th className="py-2.5 text-right">Unit Price</th>
                <th className="py-2.5 text-right">Line Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sale.items.map((item, idx) => (
                <tr key={item.sku + idx}>
                  <td className="tabular-nums py-3 text-xs text-slate-500">{idx + 1}</td>
                  <td className="py-3">
                    <div className="font-semibold text-slate-900">{item.name}</div>
                    <div className="font-mono text-[11px] text-slate-500">{item.sku}</div>
                  </td>
                  <td className="tabular-nums py-3 text-right text-slate-700">
                    {item.quantity} {item.unit}
                  </td>
                  <td className="tabular-nums py-3 text-right text-slate-700">
                    {formatCurrency(item.unitPrice)}
                  </td>
                  <td className="tabular-nums py-3 text-right font-semibold text-slate-900">
                    {formatCurrency(item.lineTotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col justify-between gap-6 border-t border-slate-200 pt-5 sm:flex-row">
          <div className="max-w-xs text-xs text-slate-500">
            {sale.notes && (
              <>
                <div className="font-semibold uppercase tracking-wider text-slate-400">
                  Notes
                </div>
                <p className="mt-1 text-slate-700">{sale.notes}</p>
              </>
            )}
          </div>

          <div className="w-full space-y-2 text-sm sm:w-64">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="tabular-nums">{formatCurrency(sale.subtotal)}</span>
            </div>
            {sale.discountAmount > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>Discount</span>
                <span className="tabular-nums text-emerald-700">
                  −{formatCurrency(sale.discountAmount)}
                </span>
              </div>
            )}
            <div className="flex justify-between text-slate-600">
              <span>Tax ({sale.taxRate}%)</span>
              <span className="tabular-nums">{formatCurrency(sale.taxAmount)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-300 pt-2.5 text-base font-bold text-slate-900">
              <span>Grand Total</span>
              <span className="tabular-nums">{formatCurrency(sale.grandTotal)}</span>
            </div>
          </div>
        </div>

        <div className="mt-8 border-t border-slate-100 pt-4 text-center text-xs text-slate-400">
          Thank you for your business! Keep this invoice for warranty claims.
        </div>
      </article>
    </div>
  );
}

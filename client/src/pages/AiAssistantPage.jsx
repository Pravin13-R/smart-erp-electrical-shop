import { useEffect, useState } from 'react';
import {
  Sparkles,
  ShieldCheck,
  AlertTriangle,
  FileBarChart2,
  Send,
  Loader2,
  AlertCircle,
  Info,
} from 'lucide-react';
import { apiRequest } from '../api/client.js';

const SAMPLE_QUESTIONS = [
  'Which electrical items are low or out of stock?',
  'What are my best selling products?',
  'Which products are moving slowly?',
  'How many purchase orders are pending?',
];

export function AiAssistantPage() {
  const [status, setStatus] = useState(null);
  const [question, setQuestion] = useState('');
  const [loadingAction, setLoadingAction] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState(null); // { title, mode, model, explanation, note, data }

  useEffect(() => {
    apiRequest('/ai/status')
      .then(setStatus)
      .catch(() => setStatus({ configured: false, readOnly: true }));
  }, []);

  const runAction = async (actionKey, title, path, body) => {
    setError('');
    setLoadingAction(actionKey);
    try {
      const data = await apiRequest(path, { method: 'POST', body });
      setResult({ title, ...data });
    } catch (err) {
      setError(err.message || 'Unable to generate explanation');
    } finally {
      setLoadingAction('');
    }
  };

  const handleAsk = async (e) => {
    e.preventDefault();
    if (!question.trim()) return;
    await runAction('ask', `Question: "${question.trim()}"`, '/ai/ask', {
      question: question.trim(),
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900">
            <Sparkles className="h-6 w-6 text-amber-500" />
            AI Assistant
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            All figures are calculated by server code; Gemini only explains them.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
            <ShieldCheck className="h-3.5 w-3.5" />
            Read-Only · Cannot modify data
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
              status?.configured
                ? 'border-sky-200 bg-sky-50 text-sky-800'
                : 'border-slate-200 bg-slate-100 text-slate-600'
            }`}
          >
            {status?.configured ? `Gemini (${status.model})` : 'Fallback mode (no API key)'}
          </span>
        </div>
      </div>

      {/* Quick Analysis Cards */}
      <div className="grid gap-4 md:grid-cols-2">
        <button
          type="button"
          disabled={Boolean(loadingAction)}
          onClick={() =>
            runAction('reorder', 'Reorder Explanation', '/ai/reorder-explanation')
          }
          className="flex items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition hover:border-amber-400 hover:bg-amber-50/30 disabled:opacity-60"
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
            {loadingAction === 'reorder' ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <AlertTriangle className="h-5 w-5" />
            )}
          </div>
          <div>
            <h2 className="font-bold text-slate-900">Reorder Explanation</h2>
            <p className="mt-1 text-xs text-slate-600">
              Explains low-stock &amp; out-of-stock alerts with code-calculated shortfalls and
              suggested reorder quantities.
            </p>
          </div>
        </button>

        <button
          type="button"
          disabled={Boolean(loadingAction)}
          onClick={() => runAction('weekly', 'Weekly Business Summary', '/ai/weekly-summary')}
          className="flex items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition hover:border-sky-400 hover:bg-sky-50/30 disabled:opacity-60"
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
            {loadingAction === 'weekly' ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <FileBarChart2 className="h-5 w-5" />
            )}
          </div>
          <div>
            <h2 className="font-bold text-slate-900">Weekly Summary</h2>
            <p className="mt-1 text-xs text-slate-600">
              Summarizes 7-day sales revenue, change vs prior week, top sellers, and pending
              purchase orders.
            </p>
          </div>
        </button>
      </div>

      {/* Ask Form */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="mb-3 text-sm font-bold text-slate-900">Ask about Sales or Stock</h2>
        <form onSubmit={handleAsk} className="flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="e.g. Which items need reordering first?"
            className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
          />
          <button
            type="submit"
            disabled={Boolean(loadingAction) || question.trim().length < 3}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {loadingAction === 'ask' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            Ask
          </button>
        </form>
        <div className="mt-3 flex flex-wrap gap-2">
          {SAMPLE_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => {
                setQuestion(q);
                runAction('ask', `Question: "${q}"`, '/ai/ask', { question: q });
              }}
              className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs text-slate-600 transition hover:border-amber-300 hover:bg-amber-50 hover:text-amber-900"
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Result */}
      {result && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">{result.title}</h2>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                result.mode === 'gemini'
                  ? 'bg-sky-100 text-sky-800'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              {result.mode === 'gemini'
                ? `Explained by ${result.model}`
                : 'Code-generated explanation'}
            </span>
          </div>

          {result.note && (
            <div className="mb-4 flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs text-sky-800">
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{result.note}</span>
            </div>
          )}

          <div className="whitespace-pre-line rounded-xl bg-slate-50 p-4 text-sm leading-relaxed text-slate-800">
            {result.explanation}
          </div>

          <details className="mt-4">
            <summary className="cursor-pointer text-xs font-semibold text-slate-500 hover:text-slate-800">
              View exact calculated data used (JSON)
            </summary>
            <pre className="mt-2 max-h-72 overflow-auto rounded-xl bg-slate-950 p-4 text-xs text-slate-200">
              {JSON.stringify(result.data, null, 2)}
            </pre>
          </details>
        </section>
      )}
    </div>
  );
}

import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api';

function FieldInput({ field, value, onChange }) {
  const base = 'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100';
  if (field.field_type === 'textarea') return <textarea className={base} rows={4} value={value} onChange={(e) => onChange(e.target.value)} required={field.required} />;
  if (field.field_type === 'dropdown') return (
    <select className={base} value={value} onChange={(e) => onChange(e.target.value)} required={field.required}>
      <option value="">Select an option</option>
      {(field.options || []).map((opt) => <option key={opt} value={opt}>{opt}</option>)}
    </select>
  );
  if (field.field_type === 'checkbox') return (
    <div className="mt-2 space-y-2">
      {(field.options || []).map((opt) => (
        <label key={opt} className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={(value || []).includes(opt)} onChange={(e) => {
            const current = value || [];
            onChange(e.target.checked ? [...current, opt] : current.filter((v) => v !== opt));
          }} />
          {opt}
        </label>
      ))}
    </div>
  );
  const typeMap = { email: 'email', number: 'number', date: 'date', text: 'text' };
  return <input className={base} type={typeMap[field.field_type] || 'text'} value={value} onChange={(e) => onChange(e.target.value)} required={field.required} />;
}

export default function PublicForm() {
  const { slug } = useParams();
  const [form, setForm] = useState(null);
  const [values, setValues] = useState({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    api(`/api/public/forms/${slug}`)
      .then((data) => {
        setForm(data.form);
        const initial = {};
        (data.form.fields || []).forEach((f) => { initial[f.id] = f.field_type === 'checkbox' ? [] : ''; });
        setValues(initial);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [slug]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const answers = Object.entries(values).map(([fieldId, value]) => ({
        field_id: Number(fieldId),
        value: Array.isArray(value) ? value.join(', ') : value,
      }));
      await api(`/api/public/forms/${slug}/submit`, {
        method: 'POST',
        body: JSON.stringify({ answers }),
      });
      setDone(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">Loading form...</div>;
  if (error && !form) return <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4"><div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-red-600 shadow-sm">{error}</div></div>;
  if (done) return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <h1 className="text-2xl font-semibold text-slate-900">Response submitted</h1>
        <p className="mt-2 text-sm text-slate-500">Thank you. Your response has been recorded.</p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-10">
      <div className="mx-auto w-full max-w-2xl">
        <div className="mb-6">
          <p className="text-sm font-medium text-indigo-600">FormFlow</p>
          <h1 className="mt-2 text-3xl font-semibold text-slate-900">{form.title}</h1>
          {form.description && <p className="mt-2 text-slate-600">{form.description}</p>}
        </div>

        {error && <div className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

        <form onSubmit={handleSubmit} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="space-y-5">
            {(form.fields || []).map((field) => (
              <div key={field.id}>
                <label className="block text-sm font-medium text-slate-700">
                  {field.label} {field.required && <span className="text-red-500">*</span>}
                </label>
                <FieldInput field={field} value={values[field.id]} onChange={(v) => setValues((prev) => ({ ...prev, [field.id]: v }))} />
              </div>
            ))}
          </div>
          <button disabled={submitting} className="mt-6 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60">
            {submitting ? 'Submitting...' : 'Submit response'}
          </button>
        </form>
      </div>
    </div>
  );
}

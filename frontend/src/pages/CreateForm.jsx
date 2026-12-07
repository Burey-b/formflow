import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '../api';
import Layout from '../components/Layout';

const FIELD_TYPES = [
  { value: 'text', label: 'Short text' },
  { value: 'textarea', label: 'Long text' },
  { value: 'email', label: 'Email' },
  { value: 'number', label: 'Number' },
  { value: 'dropdown', label: 'Dropdown' },
  { value: 'checkbox', label: 'Checkbox' },
  { value: 'date', label: 'Date' },
];

const emptyField = () => ({ label: '', field_type: 'text', required: false, options: [] });

export default function CreateForm({ user }) {
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [fields, setFields] = useState([emptyField()]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  function updateField(index, patch) {
    setFields((prev) => prev.map((f, i) => (i === index ? { ...f, ...patch } : f)));
  }

  function addField() {
    setFields((prev) => [...prev, emptyField()]);
  }

  function removeField(index) {
    setFields((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const cleanFields = fields
        .filter((f) => f.label.trim())
        .map((f, i) => ({
          label: f.label.trim(),
          field_type: f.field_type,
          required: f.required,
          options: (f.field_type === 'dropdown' || f.field_type === 'checkbox')
            ? String(f.optionsText || '').split(',').map((s) => s.trim()).filter(Boolean)
            : [],
          order: i,
        }));

      await api('/api/forms', {
        method: 'POST',
        body: JSON.stringify({ title, description, fields: cleanFields }),
      });
      navigate('/forms');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Layout user={user}>
      <div className="max-w-3xl">
        <h1 className="text-2xl font-semibold text-slate-900">Create form</h1>
        <p className="mt-1 text-sm text-slate-500">Add a title and the fields you want to collect.</p>

        {error && <div className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

        <form onSubmit={handleSubmit} className="mt-6 space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <label className="block text-sm font-medium text-slate-700">Form title</label>
            <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100" value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="e.g. Customer feedback" />
            <label className="mt-4 block text-sm font-medium text-slate-700">Description (optional)</label>
            <textarea className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What is this form for?" />
          </div>

          <div className="space-y-4">
            {fields.map((field, index) => (
              <div key={index} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-start justify-between gap-4">
                  <p className="text-sm font-medium text-slate-900">Field {index + 1}</p>
                  {fields.length > 1 && (
                    <button type="button" onClick={() => removeField(index)} className="text-slate-400 hover:text-red-600"><Trash2 size={16} /></button>
                  )}
                </div>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-medium text-slate-700">Label</label>
                    <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100" value={field.label} onChange={(e) => updateField(index, { label: e.target.value })} placeholder="e.g. Full name" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700">Type</label>
                    <select className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100" value={field.field_type} onChange={(e) => updateField(index, { field_type: e.target.value })}>
                      {FIELD_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                    </select>
                  </div>
                </div>
                {(field.field_type === 'dropdown' || field.field_type === 'checkbox') && (
                  <div className="mt-4">
                    <label className="block text-sm font-medium text-slate-700">Options (comma-separated)</label>
                    <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100" value={field.optionsText || ''} onChange={(e) => updateField(index, { optionsText: e.target.value })} placeholder="Option A, Option B, Option C" />
                  </div>
                )}
                <label className="mt-4 flex items-center gap-2 text-sm text-slate-700">
                  <input type="checkbox" checked={field.required} onChange={(e) => updateField(index, { required: e.target.checked })} />
                  Required field
                </label>
              </div>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <button type="button" onClick={addField} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
              <Plus size={16} /> Add field
            </button>
            <button disabled={saving} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60">
              {saving ? 'Saving...' : 'Save form'}
            </button>
          </div>
        </form>
      </div>
    </Layout>
  );
}

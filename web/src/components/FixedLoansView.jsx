import { useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { api } from '../api';
import { FIXED_CATEGORIES, FREQUENCY_LABELS, formatDateES, formatEUR } from '../constants';

const EMPTY_FORM = {
  name: '',
  category: 'suministros',
  amount: '',
  billing_day: '5',
  frequency: 'monthly',
  is_loan: false,
  start_date: '',
  end_date: '',
  total_amount: '',
  notes: ''
};

export default function FixedLoansView({ fixedExpenses, listId, accent = '#0A66C2', onRefresh }) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const loans = fixedExpenses.filter((f) => f.is_loan);
  const bills = fixedExpenses.filter((f) => !f.is_loan);

  const openNew = (isLoan = false) => {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      is_loan: isLoan,
      category: isLoan ? 'prestamo' : 'suministros'
    });
    setError('');
    setShowForm(true);
  };

  const openEdit = (item) => {
    setEditingId(item.id);
    setForm({
      name: item.name,
      category: item.category,
      amount: String(item.amount),
      billing_day: String(item.billing_day),
      frequency: item.frequency,
      is_loan: item.is_loan,
      start_date: item.start_date || '',
      end_date: item.end_date || '',
      total_amount: item.total_amount ? String(item.total_amount) : '',
      notes: item.notes || ''
    });
    setError('');
    setShowForm(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = {
        ...form,
        list_id: listId,
        amount: Number(form.amount),
        billing_day: Number(form.billing_day),
        is_shared: true,
        start_date: form.is_loan ? (form.start_date || null) : null,
        end_date: form.is_loan ? (form.end_date || null) : null,
        total_amount: form.is_loan && form.total_amount ? Number(form.total_amount) : null
      };
      if (editingId) {
        await api.updateFixedExpense(editingId, payload);
      } else {
        await api.createFixedExpense(payload);
      }
      setShowForm(false);
      await onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    await api.deleteFixedExpense(id);
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#0F172A]">Fijos, Préstamos y Cuotas</h2>
          <p className="text-sm text-[#64748B]">Controla cuotas con fecha fin y recibos indefinidos</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => openNew(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl text-white text-sm font-semibold shadow-sm cursor-pointer"
            style={{ backgroundColor: accent }}
          >
            <Plus className="w-4 h-4" /> Con fecha fin
          </button>
          <button
            onClick={() => openNew(false)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-white text-[#0F172A] text-sm font-semibold shadow-sm hover:bg-[#F8FAFC] cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Recibo indefinido
          </button>
        </div>
      </div>

      {/* Loans Section */}
      <div className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">Cuotas con fecha fin</h3>
        {loans.length === 0 ? (
          <div className="soft-card p-6 text-sm text-[#64748B]">
            No hay cuotas con fecha fin registradas.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {loans.map((loan) => (
              <div key={loan.id} className="soft-card p-5 space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <h4 className="font-bold text-[#0F172A]">{loan.name}</h4>
                    <p className="text-xs text-[#64748B]">
                      Cobro día {loan.billing_day} · Fin: {formatDateES(loan.end_date)}
                      {loan.is_finished ? ' · Finalizado' : ''}
                    </p>
                  </div>
                  <div className="flex gap-1">
                    <button onClick={() => openEdit(loan)} className="p-1.5 text-[#64748B] hover:text-[#0F172A] cursor-pointer">
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button onClick={() => handleDelete(loan.id)} className="p-1.5 text-[#64748B] hover:text-[#EF4444] cursor-pointer">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1">
                  <div className="soft-inner p-2.5">
                    <p className="text-[11px] text-[#64748B]">Cuota</p>
                    <p className="text-sm font-bold tabular-nums">{formatEUR(loan.amount)}</p>
                  </div>
                  <div className="soft-inner p-2.5">
                    <p className="text-[11px] text-[#64748B]">Quedan</p>
                    <p className="text-sm font-bold tabular-nums">{loan.months_remaining} meses</p>
                  </div>
                  <div className="soft-inner p-2.5">
                    <p className="text-[11px] text-[#64748B]">Por pagar</p>
                    <p className="text-sm font-bold tabular-nums" style={{ color: accent }}>{formatEUR(loan.remaining_amount)}</p>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs text-[#64748B] mb-1">
                    <span>Progreso pagado</span>
                    <span className="tabular-nums">{loan.progress_percent}%</span>
                  </div>
                  <div className="h-2 bg-[#E2E8F0] rounded-full overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${loan.progress_percent || 0}%`, backgroundColor: accent }} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Regular Fixed Bills */}
      <div className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">Recibos indefinidos</h3>
        <div className="soft-card divide-y divide-[#F1F5F9]">
          {bills.length === 0 ? (
            <p className="p-6 text-sm text-[#64748B]">Sin recibos indefinidos añadidos.</p>
          ) : (
            bills.map((bill) => (
              <div key={bill.id} className="flex items-center justify-between p-4 gap-4">
                <div>
                  <p className="font-semibold text-sm text-[#0F172A]">{bill.name}</p>
                  <p className="text-xs text-[#64748B]">
                    Indefinido · {FREQUENCY_LABELS[bill.frequency]} · Día {bill.billing_day} · Próximo: {formatDateES(bill.next_billing_date)}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <p className="text-sm font-bold tabular-nums">{formatEUR(bill.amount)}</p>
                    {bill.frequency !== 'monthly' && (
                      <p className="text-xs text-[#64748B] tabular-nums">≈ {formatEUR(bill.monthly_equivalent)}/mes</p>
                    )}
                  </div>
                  <div className="flex gap-1">
                    <button onClick={() => openEdit(bill)} className="p-1.5 text-[#64748B] hover:text-[#0F172A] cursor-pointer">
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button onClick={() => handleDelete(bill.id)} className="p-1.5 text-[#64748B] hover:text-[#EF4444] cursor-pointer">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Modal Form */}
      {showForm && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleSubmit} className="soft-card w-full max-w-lg p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base text-[#0F172A]">{editingId ? 'Editar gasto fijo' : 'Nuevo gasto fijo'}</h3>
              <button type="button" onClick={() => setShowForm(false)} className="text-[#64748B] hover:text-[#0F172A] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {error && <p className="text-sm text-[#EF4444] bg-red-50 p-3 rounded-2xl">{error}</p>}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#64748B] mb-1">Nombre</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Ej. Hipoteca, Luz, Préstamo coche"
                  className="w-full px-3 py-2 rounded-2xl bg-[#F2F4F8] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">Importe (€)</label>
                <input
                  required
                  type="number"
                  step="0.01"
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                  className="w-full px-3 py-2 rounded-2xl bg-[#F2F4F8] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">Día de cobro (1-31)</label>
                <input
                  required
                  type="number"
                  min="1"
                  max="31"
                  value={form.billing_day}
                  onChange={(e) => setForm({ ...form, billing_day: e.target.value })}
                  className="w-full px-3 py-2 rounded-2xl bg-[#F2F4F8] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">Categoría</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full px-3 py-2 rounded-2xl bg-[#F2F4F8] text-sm"
                >
                  {FIXED_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>{c.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">Frecuencia</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {Object.entries(FREQUENCY_LABELS).map(([k, v]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setForm({ ...form, frequency: k })}
                      className={`px-2.5 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                        form.frequency === k ? 'text-white' : 'bg-[#F2F4F8] text-[#64748B]'
                      }`}
                      style={form.frequency === k ? { backgroundColor: accent } : undefined}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#64748B] mb-1.5">Duración de la cuota</label>
                <div className="grid grid-cols-2 gap-2 p-1 bg-[#F2F4F8] rounded-2xl">
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, is_loan: false, end_date: '', start_date: '', total_amount: '' })}
                    className={`px-3 py-2 rounded-xl text-sm font-semibold cursor-pointer ${
                      !form.is_loan ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#64748B]'
                    }`}
                  >
                    Indefinido (siempre)
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, is_loan: true })}
                    className={`px-3 py-2 rounded-xl text-sm font-semibold cursor-pointer ${
                      form.is_loan ? 'text-white shadow-xs' : 'text-[#64748B]'
                    }`}
                    style={form.is_loan ? { backgroundColor: accent } : undefined}
                  >
                    Con fecha fin
                  </button>
                </div>
              </div>

              {form.is_loan && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-[#64748B] mb-1">Fecha inicio (opcional)</label>
                    <input
                      type="date"
                      value={form.start_date}
                      onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                      className="w-full px-3 py-2 rounded-2xl bg-[#F2F4F8] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#64748B] mb-1">Fecha fin</label>
                    <input
                      required={form.is_loan}
                      type="date"
                      value={form.end_date}
                      onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                      className="w-full px-3 py-2 rounded-2xl bg-[#F2F4F8] text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-[#64748B] mb-1">Importe total inicial (€, opcional)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={form.total_amount}
                      onChange={(e) => setForm({ ...form, total_amount: e.target.value })}
                      className="w-full px-3 py-2 rounded-2xl bg-[#F2F4F8] text-sm"
                    />
                  </div>
                </>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2 rounded-2xl bg-[#F2F4F8] text-sm font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-2xl text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
                style={{ backgroundColor: accent }}
              >
                {saving ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

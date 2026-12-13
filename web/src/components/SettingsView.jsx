import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '../api';
import { formatEUR } from '../constants';

export default function SettingsView({ incomes, month, listId, accent = '#0A66C2', onRefresh, onDeleteAccount }) {
  const [incTitle, setIncTitle] = useState('');
  const [incAmount, setIncAmount] = useState('');
  const [incRecurring, setIncRecurring] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const handleAddIncome = async (e) => {
    e.preventDefault();
    if (!incTitle.trim() || !incAmount) return;
    await api.createIncome({
      list_id: listId,
      title: incTitle.trim(),
      amount: Number(incAmount),
      month,
      is_recurring: incRecurring
    });
    setIncTitle('');
    setIncAmount('');
    await onRefresh();
  };

  const handleDeleteIncome = async (id) => {
    await api.deleteIncome(id);
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-[#0F172A]">Ingresos del Espacio</h2>
        <p className="text-sm text-[#64748B]">Gestiona los ingresos para calcular el disponible del mes</p>
      </div>

      <div className="soft-card p-5 space-y-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">Ingresos mensuales</h3>

        <form onSubmit={handleAddIncome} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-[#64748B] mb-1">Concepto</label>
            <input
              required
              value={incTitle}
              onChange={(e) => setIncTitle(e.target.value)}
              placeholder="Ej. Nómina, Alquiler..."
              className="w-full px-3 py-2 rounded-2xl bg-[#F2F4F8] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#64748B] mb-1">Importe (€)</label>
            <input
              required
              type="number"
              step="0.01"
              value={incAmount}
              onChange={(e) => setIncAmount(e.target.value)}
              className="w-full px-3 py-2 rounded-2xl bg-[#F2F4F8] text-sm"
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-1.5 text-xs text-[#64748B]">
              <input
                type="checkbox"
                checked={incRecurring}
                onChange={(e) => setIncRecurring(e.target.checked)}
              />
              Fijo mensual
            </label>
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-4 py-2 rounded-2xl text-white text-sm font-semibold cursor-pointer"
              style={{ backgroundColor: accent }}
            >
              <Plus className="w-4 h-4" /> Añadir
            </button>
          </div>
        </form>

        <div className="divide-y divide-[#F1F5F9]">
          {incomes.map((inc) => (
            <div key={inc.id} className="flex items-center justify-between py-3">
              <div>
                <p className="text-sm font-semibold text-[#0F172A]">{inc.title}</p>
                <p className="text-xs text-[#64748B]">
                  {inc.is_recurring ? 'Recurrente mensual' : `Solo ${inc.month}`}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-sm font-bold tabular-nums" style={{ color: accent }}>{formatEUR(inc.amount)}</span>
                <button
                  onClick={() => handleDeleteIncome(inc.id)}
                  className="p-1.5 text-[#64748B] hover:text-[#EF4444] cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {onDeleteAccount && (
        <div className="soft-card p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#0F172A]">Zona de cuenta</h3>
            <p className="text-xs text-[#64748B]">Elimina tu cuenta, tus sesiones y tus listas propias de forma permanente.</p>
          </div>
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="px-4 py-2 rounded-2xl bg-red-50 text-[#EF4444] text-xs font-semibold hover:bg-red-100 cursor-pointer"
            >
              Eliminar cuenta
            </button>
          ) : (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-3.5 py-2 rounded-2xl bg-[#F2F4F8] text-xs font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={onDeleteAccount}
                className="px-3.5 py-2 rounded-2xl bg-[#EF4444] text-white text-xs font-semibold cursor-pointer"
              >
                Confirmar borrado
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

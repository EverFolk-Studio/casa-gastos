import { useState } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import { api } from '../api';
import { ALL_CATEGORY_MAP, VARIABLE_CATEGORIES, formatDateES, formatEUR } from '../constants';

export default function ExpensesView({ expenses, month, listId, accent = '#0A66C2', onRefresh }) {
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('supermercado');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [filterCat, setFilterCat] = useState('all');
  const [saving, setSaving] = useState(false);

  const [editingId, setEditingId] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [editAmount, setEditAmount] = useState('');

  const filtered = filterCat === 'all' ? expenses : expenses.filter((e) => e.category === filterCat);
  const totalFiltered = filtered.reduce((acc, e) => acc + Number(e.amount), 0);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!title.trim() || !amount) return;
    setSaving(true);
    try {
      await api.createExpense({
        list_id: listId,
        title: title.trim(),
        amount: Number(amount),
        category,
        date
      });
      setTitle('');
      setAmount('');
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (item) => {
    setEditingId(item.id);
    setEditTitle(item.title);
    setEditAmount(String(item.amount));
  };

  const saveEdit = async (id) => {
    if (!editTitle.trim() || Number(editAmount) <= 0) return;
    await api.updateExpense(id, { title: editTitle.trim(), amount: Number(editAmount) });
    setEditingId(null);
    await onRefresh();
  };

  const handleDelete = async (id) => {
    await api.deleteExpense(id);
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-[#0F172A]">Compras y Gastos Variables</h2>
        <p className="text-sm text-[#64748B]">Apunta o edita compras del día a día ({month})</p>
      </div>

      {/* Quick Add Form */}
      <form onSubmit={handleAdd} className="soft-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
        <div className="lg:col-span-2">
          <label className="block text-xs font-medium text-[#64748B] mb-1">Concepto</label>
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ej. Compra Mercadona, Abono..."
            className="w-full px-3 py-2 rounded-2xl bg-[#F2F4F8] text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#64748B] mb-1">Importe (€)</label>
          <input
            required
            type="number"
            step="0.01"
            min="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0,00"
            className="w-full px-3 py-2 rounded-2xl bg-[#F2F4F8] text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#64748B] mb-1">Categoría</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full px-3 py-2 rounded-2xl bg-[#F2F4F8] text-sm"
          >
            {VARIABLE_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>{c.label}</option>
            ))}
          </select>
        </div>
        <div className="flex gap-2 min-w-0">
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="min-w-0 flex-1 px-2.5 py-2 rounded-2xl bg-[#F2F4F8] text-xs"
          />
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center px-3.5 py-2 rounded-2xl text-white text-sm font-semibold shrink-0 cursor-pointer"
            style={{ backgroundColor: accent }}
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </form>

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          <button
            onClick={() => setFilterCat('all')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
              filterCat === 'all' ? 'text-white shadow-sm' : 'bg-white text-[#64748B] shadow-xs'
            }`}
            style={filterCat === 'all' ? { backgroundColor: accent } : undefined}
          >
            Todas
          </button>
          {VARIABLE_CATEGORIES.map((c) => (
            <button
              key={c.id}
              onClick={() => setFilterCat(c.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                filterCat === c.id ? 'text-white shadow-sm' : 'bg-white text-[#64748B] shadow-xs'
              }`}
              style={filterCat === c.id ? { backgroundColor: accent } : undefined}
            >
              {c.label}
            </button>
          ))}
        </div>
        <p className="text-sm font-bold tabular-nums text-[#0F172A]">
          Total: {formatEUR(totalFiltered)}
        </p>
      </div>

      {/* Expense List */}
      <div className="soft-card divide-y divide-[#F1F5F9]">
        {filtered.length === 0 ? (
          <p className="p-6 text-sm text-[#64748B] text-center">No hay compras registradas para este filtro.</p>
        ) : (
          filtered.map((item) => {
            const cat = ALL_CATEGORY_MAP[item.category] || { label: item.category, color: '#64748B' };
            const isEditing = editingId === item.id;
            return (
              <div key={item.id} className="flex items-center justify-between p-4 gap-3">
                {isEditing ? (
                  <div className="flex flex-1 items-center gap-2">
                    <input
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="flex-1 px-3 py-1.5 rounded-xl bg-[#F2F4F8] text-sm"
                    />
                    <input
                      type="number"
                      step="0.01"
                      value={editAmount}
                      onChange={(e) => setEditAmount(e.target.value)}
                      className="w-28 px-3 py-1.5 rounded-xl bg-[#F2F4F8] text-sm"
                    />
                    <button onClick={() => saveEdit(item.id)} className="p-1.5 text-[#10B981] cursor-pointer">
                      <Check className="w-4 h-4" />
                    </button>
                    <button onClick={() => setEditingId(null)} className="p-1.5 text-[#64748B] cursor-pointer">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#0F172A] truncate">{item.title}</p>
                        <p className="text-xs text-[#64748B]">
                          {cat.label} · {formatDateES(item.date)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-sm font-bold tabular-nums text-[#EF4444]">-{formatEUR(item.amount)}</span>
                      <button onClick={() => startEdit(item)} className="p-1.5 text-[#64748B] hover:text-[#0F172A] cursor-pointer">
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button onClick={() => handleDelete(item.id)} className="p-1.5 text-[#64748B] hover:text-[#EF4444] cursor-pointer">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

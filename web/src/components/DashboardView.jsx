import { FREQUENCY_LABELS, formatDateES, formatEUR } from '../constants';

export default function DashboardView({ summary, fixedExpenses, expenses, activeScope, month, onNavigate }) {
  if (!summary) return null;
  const { totals, loans } = summary;
  const indefiniteBills = (fixedExpenses || []).filter((f) => !f.is_loan);
  const recentPurchases = (expenses || []).slice(0, 5);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
      {/* Left Panel (1/3) */}
      <div
        className="lg:col-span-4 min-w-0 p-5 sm:p-6 text-white rounded-[24px] flex flex-col justify-between space-y-6 sm:space-y-8 shadow-[0_10px_30px_rgba(15,23,42,0.12)]"
        style={{ background: activeScope.gradient }}
      >
        <div>
          <span className="inline-block px-3 py-1 rounded-full bg-white/20 text-xs font-semibold">
            {activeScope.label} · {month}
          </span>
          <p className="text-xs text-white/80 mt-5">Disponible este mes</p>
          <p className="text-3xl sm:text-4xl font-bold tabular-nums mt-1 tracking-tight">
            {formatEUR(totals.available)}
          </p>
          <p className="text-xs text-white/75 mt-2">
            Deuda pendiente total: <span className="font-semibold tabular-nums">{formatEUR(totals.debt_remaining)}</span>
          </p>
        </div>

        <div className="space-y-3 pt-5 border-t border-white/20 text-sm">
          <div className="flex justify-between">
            <span className="text-white/80">Ingresos</span>
            <span className="font-semibold tabular-nums">{formatEUR(totals.income)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-white/80">Fijos / mes</span>
            <span className="font-semibold tabular-nums">{formatEUR(totals.fixed)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-white/80">Compras</span>
            <span className="font-semibold tabular-nums">{formatEUR(totals.variable)}</span>
          </div>
        </div>
      </div>

      {/* Right Area (2/3) */}
      <div className="lg:col-span-8 min-w-0 space-y-4 sm:space-y-5">
        {/* Top: Cuotas con fecha fin */}
        <div className="soft-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
              Cuotas con fecha fin
            </h2>
            <button
              onClick={() => onNavigate('fixed')}
              className="text-xs font-semibold hover:underline cursor-pointer"
              style={{ color: activeScope.accent }}
            >
              Gestionar
            </button>
          </div>

          {loans.length === 0 ? (
            <p className="text-sm text-[#64748B] py-2">No hay cuotas con fecha fin activas.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {loans.map((loan) => (
                <div key={loan.id} className="soft-inner p-4 space-y-2.5">
                  <div className="flex justify-between items-baseline gap-2">
                    <span className="text-sm font-bold text-[#0F172A]">{loan.name}</span>
                    <span className="text-sm font-bold tabular-nums" style={{ color: activeScope.accent }}>
                      {formatEUR(loan.remaining_amount)}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#E2E8F0] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${loan.progress_percent || 0}%`, backgroundColor: activeScope.accent }}
                    />
                  </div>
                  <div className="flex justify-between text-xs text-[#64748B]">
                    <span>Fin {formatDateES(loan.end_date)} · {loan.months_remaining} cuotas</span>
                    <span className="tabular-nums font-medium">{formatEUR(loan.amount)}/mes</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Bottom 2 columns: Indefinidos + Compras */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="soft-card p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                Recibos indefinidos
              </h2>
              <button
                onClick={() => onNavigate('fixed')}
                className="text-xs font-semibold hover:underline cursor-pointer"
                style={{ color: activeScope.accent }}
              >
                Ver todos
              </button>
            </div>
            {indefiniteBills.length === 0 ? (
              <p className="text-sm text-[#64748B]">Sin recibos indefinidos.</p>
            ) : (
              <div className="space-y-3">
                {indefiniteBills.map((bill) => (
                  <div key={bill.id} className="flex justify-between items-center text-sm pb-2.5 border-b border-[#F1F5F9] last:border-0 last:pb-0">
                    <div>
                      <p className="font-semibold text-[#0F172A]">{bill.name}</p>
                      <p className="text-xs text-[#64748B]">
                        Indefinido · {FREQUENCY_LABELS[bill.frequency]} · Día {bill.billing_day}
                      </p>
                    </div>
                    <span className="font-bold tabular-nums text-[#0F172A]">{formatEUR(bill.amount)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="soft-card p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                Últimas compras
              </h2>
              <button
                onClick={() => onNavigate('expenses')}
                className="text-xs font-semibold hover:underline cursor-pointer"
                style={{ color: activeScope.accent }}
              >
                Añadir
              </button>
            </div>
            {recentPurchases.length === 0 ? (
              <p className="text-sm text-[#64748B]">Sin compras este mes.</p>
            ) : (
              <div className="space-y-3">
                {recentPurchases.map((item) => (
                  <div key={item.id} className="flex justify-between items-center text-sm pb-2.5 border-b border-[#F1F5F9] last:border-0 last:pb-0">
                    <div>
                      <p className="font-semibold text-[#0F172A]">{item.title}</p>
                      <p className="text-xs text-[#64748B]">{formatDateES(item.date)}</p>
                    </div>
                    <span className="font-bold tabular-nums text-[#EF4444]">-{formatEUR(item.amount)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

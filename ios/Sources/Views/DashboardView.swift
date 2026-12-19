import SwiftUI

struct DashboardView: View {
    @Environment(HouseStore.self) private var store

    private var indefiniteBills: [FixedExpense] {
        store.fixedExpenses.filter { !$0.isLoan }
    }

    private var recentPurchases: [VariableExpense] {
        Array(store.expenses.prefix(5))
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 16) {
                    if let error = store.errorMessage {
                        Label(error, systemImage: "wifi.exclamationmark")
                            .foregroundStyle(AppTheme.terracotta)
                            .font(.subheadline)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding()
                            .background(AppTheme.softCard, in: RoundedRectangle(cornerRadius: 22))
                    }

                    if let summary = store.summary {
                        // Hero Balance Card (Cristal Suave)
                        VStack(alignment: .leading, spacing: 16) {
                            HStack {
                                Text("\(store.selectedScope.title) · \(summary.month)")
                                    .font(.caption.weight(.semibold))
                                    .padding(.horizontal, 10)
                                    .padding(.vertical, 5)
                                    .background(.white.opacity(0.2), in: Capsule())
                                Spacer()
                            }

                            VStack(alignment: .leading, spacing: 4) {
                                Text("Disponible este mes")
                                    .font(.caption)
                                    .foregroundStyle(.white.opacity(0.8))
                                Text(AppFormatters.formatEUR(summary.totals.available))
                                    .font(.system(.largeTitle, design: .rounded, weight: .bold))
                                    .monospacedDigit()
                            }

                            Divider().overlay(.white.opacity(0.2))

                            HStack {
                                HeroStat(title: "Ingresos", value: summary.totals.income)
                                Spacer()
                                HeroStat(title: "Fijos / mes", value: summary.totals.fixed)
                                Spacer()
                                HeroStat(title: "Compras", value: summary.totals.variable)
                            }

                            HStack {
                                HeroStat(title: "Comunes", value: summary.totals.commonTotal)
                                Spacer()
                                HeroStat(title: "Personales", value: summary.totals.personalTotal)
                                Spacer()
                                Color.clear.frame(width: 60, height: 1)
                            }
                        }
                        .foregroundStyle(.white)
                        .padding(20)
                        .background(AppTheme.heroGradient(for: store.selectedScope), in: RoundedRectangle(cornerRadius: 24))
                        .shadow(color: .black.opacity(0.10), radius: 14, y: 6)

                        // 1. Cuotas con fecha fin
                        SoftSectionCard(title: "Cuotas con fecha fin") {
                            if summary.loans.isEmpty {
                                Text("No hay cuotas con fecha fin activas.")
                                    .font(.subheadline)
                                    .foregroundStyle(.secondary)
                            } else {
                                VStack(spacing: 12) {
                                    ForEach(summary.loans) { loan in
                                        VStack(alignment: .leading, spacing: 8) {
                                            HStack {
                                                Text(loan.name).font(.subheadline.weight(.bold))
                                                ExpenseTypeBadge(isShared: loan.isShared)
                                                Spacer()
                                                Text(AppFormatters.formatEUR(loan.remainingAmount ?? 0))
                                                    .font(.subheadline.weight(.bold))
                                                    .monospacedDigit()
                                                    .foregroundStyle(AppTheme.accent(for: store.selectedScope))
                                            }
                                            ProgressView(value: (loan.progressPercent ?? 0) / 100.0)
                                                .tint(AppTheme.accent(for: store.selectedScope))
                                            HStack {
                                                Text("Fin \(AppFormatters.displayDate(loan.endDate)) · \(loan.monthsRemaining ?? 0) cuotas")
                                                Spacer()
                                                Text(AppFormatters.formatEUR(loan.amount) + "/mes").monospacedDigit()
                                            }
                                            .font(.caption)
                                            .foregroundStyle(.secondary)
                                        }
                                        .padding(12)
                                        .background(AppTheme.softBackground, in: RoundedRectangle(cornerRadius: 16))
                                    }
                                }
                            }
                        }

                        // 2. Recibos indefinidos
                        SoftSectionCard(title: "Recibos indefinidos") {
                            if indefiniteBills.isEmpty {
                                Text("Sin recibos indefinidos.")
                                    .font(.subheadline)
                                    .foregroundStyle(.secondary)
                            } else {
                                VStack(spacing: 10) {
                                    ForEach(indefiniteBills) { bill in
                                        HStack {
                                            VStack(alignment: .leading, spacing: 2) {
                                                HStack(spacing: 6) {
                                                    Text(bill.name).font(.subheadline.weight(.semibold))
                                                    ExpenseTypeBadge(isShared: bill.isShared)
                                                }
                                                Text("Indefinido · \(AppFormatters.frequencyLabel(bill.frequency)) · Día \(bill.billingDay)")
                                                    .font(.caption)
                                                    .foregroundStyle(.secondary)
                                            }
                                            Spacer()
                                            Text(AppFormatters.formatEUR(bill.amount))
                                                .font(.subheadline.weight(.bold))
                                                .monospacedDigit()
                                        }
                                        if bill.id != indefiniteBills.last?.id {
                                            Divider()
                                        }
                                    }
                                }
                            }
                        }

                        // 3. Últimas compras
                        SoftSectionCard(title: "Últimas compras") {
                            if recentPurchases.isEmpty {
                                Text("Sin compras registradas este mes.")
                                    .font(.subheadline)
                                    .foregroundStyle(.secondary)
                            } else {
                                VStack(spacing: 10) {
                                    ForEach(recentPurchases) { item in
                                        HStack {
                                            VStack(alignment: .leading, spacing: 2) {
                                                HStack(spacing: 6) {
                                                    Text(item.title).font(.subheadline.weight(.semibold))
                                                    ExpenseTypeBadge(isShared: item.isShared)
                                                }
                                                Text(AppFormatters.displayDate(item.date))
                                                    .font(.caption)
                                                    .foregroundStyle(.secondary)
                                            }
                                            Spacer()
                                            Text("-" + AppFormatters.formatEUR(item.amount))
                                                .font(.subheadline.weight(.bold))
                                                .monospacedDigit()
                                                .foregroundStyle(AppTheme.terracotta)
                                        }
                                        if item.id != recentPurchases.last?.id {
                                            Divider()
                                        }
                                    }
                                }
                            }
                        }
                    } else if store.isLoading {
                        ProgressView("Cargando resumen...")
                            .padding(.top, 40)
                    }
                }
                .padding()
            }
            .background(AppTheme.softBackground)
            .navigationTitle(store.activeList?.displayTitle(for: store.currentUser?.id) ?? store.selectedScope.title)
            .toolbar {
                ToolbarItemGroup(placement: .topBarTrailing) {
                    Button {
                        Task { await store.shiftMonth(by: -1) }
                    } label: {
                        Image(systemName: "chevron.left")
                    }
                    .accessibilityLabel("Mes anterior")
                    Text(store.selectedMonth)
                        .font(.caption.weight(.semibold))
                        .monospacedDigit()
                    Button {
                        Task { await store.shiftMonth(by: 1) }
                    } label: {
                        Image(systemName: "chevron.right")
                    }
                    .accessibilityLabel("Mes siguiente")
                }
            }
            .refreshable {
                await store.refreshAll()
            }
        }
    }
}

private struct HeroStat: View {
    let title: String
    let value: Double

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title)
                .font(.caption2)
                .foregroundStyle(.white.opacity(0.75))
            Text(AppFormatters.formatEUR(value))
                .font(.subheadline.weight(.bold))
                .monospacedDigit()
        }
    }
}

private struct SoftSectionCard<Content: View>: View {
    let title: String
    @ViewBuilder let content: Content

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(title.uppercased())
                .font(.caption.weight(.bold))
                .foregroundStyle(.secondary)
            content
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .background(AppTheme.softCard, in: RoundedRectangle(cornerRadius: 22))
        .shadow(color: .black.opacity(0.04), radius: 12, y: 4)
    }
}

struct ExpenseTypeBadge: View {
    let isShared: Bool

    var body: some View {
        Text(isShared ? "Común" : "Personal")
            .font(.caption2.weight(.semibold))
            .padding(.horizontal, 7)
            .padding(.vertical, 2)
            .foregroundStyle(isShared ? Color.blue : Color.orange)
            .background((isShared ? Color.blue : Color.orange).opacity(0.14), in: Capsule())
    }
}

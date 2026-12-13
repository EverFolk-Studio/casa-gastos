import SwiftUI

struct FixedLoansView: View {
    @Environment(HouseStore.self) private var store
    @State private var showingAdd = false
    @State private var feedbackCount = 0

    private var loans: [FixedExpense] {
        store.fixedExpenses.filter(\.isLoan)
    }

    private var bills: [FixedExpense] {
        store.fixedExpenses.filter { !$0.isLoan }
    }

    var body: some View {
        NavigationStack {
            List {
                Section("Préstamos e Hipoteca") {
                    if loans.isEmpty {
                        Text("No hay préstamos registrados.")
                            .foregroundStyle(.secondary)
                    } else {
                        ForEach(loans) { loan in
                            VStack(alignment: .leading, spacing: 8) {
                                HStack {
                                    Text(loan.name).font(.headline)
                                    Spacer()
                                    Text(AppFormatters.formatEUR(loan.amount) + "/mes")
                                        .font(.subheadline.weight(.semibold))
                                        .monospacedDigit()
                                }
                                ProgressView(value: (loan.progressPercent ?? 0) / 100.0)
                                    .tint(AppTheme.emerald)
                                HStack {
                                    Text("Pendiente: \(AppFormatters.formatEUR(loan.remainingAmount ?? 0))")
                                        .foregroundStyle(AppTheme.ochre)
                                    Spacer()
                                    Text("\(loan.monthsRemaining ?? 0) meses · Fin \(AppFormatters.displayDate(loan.endDate))")
                                        .foregroundStyle(.secondary)
                                }
                                .font(.caption)
                                .monospacedDigit()
                            }
                            .padding(.vertical, 4)
                            .swipeActions {
                                Button(role: .destructive) {
                                    Task { await store.deleteFixedExpense(id: loan.id) }
                                } label: {
                                    Label("Eliminar", systemImage: "trash")
                                }
                            }
                        }
                    }
                }

                Section("Suministros y Recibos") {
                    if bills.isEmpty {
                        Text("No hay recibos fijos.")
                            .foregroundStyle(.secondary)
                    } else {
                        ForEach(bills) { bill in
                            HStack {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(bill.name).font(.body.weight(.medium))
                                    Text("Indefinido · \(AppFormatters.frequencyLabel(bill.frequency)) · Día \(bill.billingDay)")
                                        .font(.caption)
                                        .foregroundStyle(.secondary)
                                }
                                Spacer()
                                Text(AppFormatters.formatEUR(bill.amount))
                                    .font(.subheadline.weight(.semibold))
                                    .monospacedDigit()
                            }
                            .swipeActions {
                                Button(role: .destructive) {
                                    Task { await store.deleteFixedExpense(id: bill.id) }
                                } label: {
                                    Label("Eliminar", systemImage: "trash")
                                }
                            }
                        }
                    }
                }
            }
            .navigationTitle("Fijos y Préstamos")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        showingAdd = true
                    } label: {
                        Image(systemName: "plus")
                    }
                }
            }
            .sheet(isPresented: $showingAdd) {
                AddFixedExpenseSheet(onSaved: { feedbackCount += 1 })
            }
            .sensoryFeedback(.success, trigger: feedbackCount)
            .refreshable {
                await store.refreshAll()
            }
        }
    }
}

private struct AddFixedExpenseSheet: View {
    @Environment(HouseStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    let onSaved: () -> Void

    @State private var name = ""
    @State private var amountText = ""
    @State private var category = "suministros"
    @State private var billingDay = 5
    @State private var frequency = "monthly"
    @State private var isLoan = false
    @State private var endDate = Calendar.current.date(byAdding: .year, value: 3, to: Date()) ?? Date()
    @State private var totalAmountText = ""
    @State private var isSaving = false

    private let categories = ["hipoteca", "prestamo", "suministros", "seguros", "suscripciones", "otros"]

    var body: some View {
        NavigationStack {
            Form {
                Section("Datos principales") {
                    TextField("Nombre (ej. Hipoteca, Luz)", text: $name)
                    TextField("Cuota / Importe (€)", text: $amountText)
                        .keyboardType(.decimalPad)
                    Picker("Categoría", selection: $category) {
                        ForEach(categories, id: \.self) { cat in
                            Text(AppFormatters.categoryLabel(cat)).tag(cat)
                        }
                    }
                    Stepper("Día de cobro: \(billingDay)", value: $billingDay, in: 1...31)
                    Picker("Frecuencia", selection: $frequency) {
                        Text("Mensual").tag("monthly")
                        Text("Bimestral").tag("bimonthly")
                        Text("Trimestral").tag("quarterly")
                        Text("Anual").tag("annual")
                    }
                }

                Section("Duración de la cuota") {
                    Picker("Duración", selection: $isLoan) {
                        Text("Indefinido").tag(false)
                        Text("Con fecha fin").tag(true)
                    }
                    .pickerStyle(.segmented)
                    .onChange(of: isLoan) { _, newVal in
                        if newVal && category == "suministros" {
                            category = "prestamo"
                        }
                    }

                    if isLoan {
                        DatePicker("Fecha fin", selection: $endDate, displayedComponents: .date)
                        TextField("Importe inicial (opcional €)", text: $totalAmountText)
                            .keyboardType(.decimalPad)
                    } else {
                        Text("Se cobrará de forma indefinida (luz, agua, internet, etc.).")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }
                }
            }
            .navigationTitle("Nuevo gasto fijo")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancelar") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Guardar") {
                        Task { await save() }
                    }
                    .disabled(isSaving || name.trimmingCharacters(in: .whitespaces).isEmpty || Double(amountText.replacingOccurrences(of: ",", with: ".")) == nil)
                }
            }
        }
    }

    private func save() async {
        guard let amount = Double(amountText.replacingOccurrences(of: ",", with: ".")),
              let listId = store.activeList?.id else { return }
        isSaving = true
        defer { isSaving = false }

        let totalAmount = Double(totalAmountText.replacingOccurrences(of: ",", with: "."))
        let payload = CreateFixedExpensePayload(
            listId: listId,
            name: name.trimmingCharacters(in: .whitespaces),
            category: category,
            amount: amount,
            billingDay: billingDay,
            frequency: frequency,
            memberId: nil,
            isShared: true,
            isLoan: isLoan,
            startDate: isLoan ? AppFormatters.isoDateString(from: Date()) : nil,
            endDate: isLoan ? AppFormatters.isoDateString(from: endDate) : nil,
            totalAmount: isLoan ? totalAmount : nil
        )
        if await store.addFixedExpense(payload) {
            onSaved()
            dismiss()
        }
    }
}

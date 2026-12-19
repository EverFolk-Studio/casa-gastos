import SwiftUI

private enum PurchaseScopeFilter: String, CaseIterable {
    case all = "Todos"
    case common = "Comunes"
    case personal = "Personales"
}

struct ExpensesView: View {
    @Environment(HouseStore.self) private var store
    @State private var showingAdd = false
    @State private var editingExpense: VariableExpense?
    @State private var feedbackCount = 0
    @State private var selectedFilter: PurchaseScopeFilter = .all

    private var commonTotal: Double {
        store.expenses.filter(\.isShared).reduce(0) { $0 + $1.amount }
    }

    private var personalTotal: Double {
        store.expenses.filter { !$0.isShared }.reduce(0) { $0 + $1.amount }
    }

    private var filteredExpenses: [VariableExpense] {
        switch selectedFilter {
        case .all: return store.expenses
        case .common: return store.expenses.filter(\.isShared)
        case .personal: return store.expenses.filter { !$0.isShared }
        }
    }

    var body: some View {
        NavigationStack {
            List {
                Section {
                    Picker("Filtrar", selection: $selectedFilter) {
                        ForEach(PurchaseScopeFilter.allCases, id: \.self) { filter in
                            Text(filter.rawValue).tag(filter)
                        }
                    }
                    .pickerStyle(.segmented)

                    HStack(spacing: 12) {
                        PurchaseSummaryPill(title: "Comunes", value: commonTotal, tint: .blue)
                        PurchaseSummaryPill(title: "Personales", value: personalTotal, tint: .orange)
                    }
                }

                if filteredExpenses.isEmpty {
                    ContentUnavailableView(
                        "Sin compras este mes",
                        systemImage: "cart",
                        description: Text("Pulsa + para apuntar tu primera compra.")
                    )
                } else {
                    ForEach(filteredExpenses) { item in
                        Button {
                            editingExpense = item
                        } label: {
                            HStack {
                                VStack(alignment: .leading, spacing: 2) {
                                    HStack(spacing: 6) {
                                        Text(item.title)
                                            .font(.body.weight(.medium))
                                        ExpenseTypeBadge(isShared: item.isShared)
                                    }
                                    Text("\(AppFormatters.categoryLabel(item.category)) · \(AppFormatters.displayDate(item.date))")
                                        .font(.caption)
                                        .foregroundStyle(.secondary)
                                }
                                Spacer()
                                Text(AppFormatters.formatEUR(item.amount))
                                    .font(.subheadline.weight(.semibold))
                                    .monospacedDigit()
                            }
                        }
                        .buttonStyle(.plain)
                        .swipeActions {
                            Button(role: .destructive) {
                                Task { await store.deleteExpense(id: item.id) }
                            } label: {
                                Label("Eliminar", systemImage: "trash")
                            }
                            Button {
                                editingExpense = item
                            } label: {
                                Label("Editar", systemImage: "pencil")
                            }
                            .tint(.blue)
                        }
                    }
                }
            }
            .navigationTitle("Compras")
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
                ExpenseFormSheet(editing: nil, onSaved: { feedbackCount += 1 })
            }
            .sheet(item: $editingExpense) { item in
                ExpenseFormSheet(editing: item, onSaved: { feedbackCount += 1 })
            }
            .sensoryFeedback(.success, trigger: feedbackCount)
            .refreshable {
                await store.refreshAll()
            }
        }
    }
}

private struct PurchaseSummaryPill: View {
    let title: String
    let value: Double
    let tint: Color

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title)
                .font(.caption2.weight(.medium))
                .foregroundStyle(.secondary)
            Text(AppFormatters.formatEUR(value))
                .font(.subheadline.weight(.bold))
                .monospacedDigit()
                .foregroundStyle(tint)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 12)
        .padding(.vertical, 8)
        .background(tint.opacity(0.10), in: RoundedRectangle(cornerRadius: 12))
    }
}

private struct ExpenseFormSheet: View {
    @Environment(HouseStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    let editing: VariableExpense?
    let onSaved: () -> Void

    @State private var title: String
    @State private var amountText: String
    @State private var category: String
    @State private var date: Date
    @State private var isShared: Bool
    @State private var isSaving = false

    private let categories = ["supermercado", "hogar", "restaurantes", "transporte", "salud", "otros"]

    init(editing: VariableExpense?, onSaved: @escaping () -> Void) {
        self.editing = editing
        self.onSaved = onSaved
        _title = State(initialValue: editing?.title ?? "")
        _amountText = State(initialValue: editing.map { String(format: "%.2f", $0.amount) } ?? "")
        _category = State(initialValue: editing?.category ?? "supermercado")
        let parsedDate: Date? = editing.flatMap { item in
            let f = DateFormatter()
            f.dateFormat = "yyyy-MM-dd"
            return f.date(from: item.date)
        }
        _date = State(initialValue: parsedDate ?? Date())
        _isShared = State(initialValue: editing?.isShared ?? true)
    }

    var body: some View {
        NavigationStack {
            Form {
                TextField("Concepto (ej. Mercadona, Farmacia)", text: $title)
                TextField("Importe (€)", text: $amountText)
                    .keyboardType(.decimalPad)
                Picker("Tipo de gasto", selection: $isShared) {
                    Text("Común").tag(true)
                    Text("Personal").tag(false)
                }
                .pickerStyle(.segmented)
                Picker("Categoría", selection: $category) {
                    ForEach(categories, id: \.self) { cat in
                        Text(AppFormatters.categoryLabel(cat)).tag(cat)
                    }
                }
                DatePicker("Fecha", selection: $date, displayedComponents: .date)
            }
            .navigationTitle(editing != nil ? "Editar compra" : "Nueva compra")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancelar") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Guardar") {
                        Task { await save() }
                    }
                    .disabled(isSaving || title.trimmingCharacters(in: .whitespaces).isEmpty || (Double(amountText.replacingOccurrences(of: ",", with: ".")) ?? 0) <= 0)
                }
            }
        }
    }

    private func save() async {
        guard let amount = Double(amountText.replacingOccurrences(of: ",", with: ".")), amount > 0,
              let listId = store.activeList?.id else { return }
        isSaving = true
        defer { isSaving = false }

        let payload = CreateVariableExpensePayload(
            listId: listId,
            title: title.trimmingCharacters(in: .whitespaces),
            amount: amount,
            category: category,
            date: AppFormatters.isoDateString(from: date),
            memberId: editing?.memberId,
            isShared: isShared
        )

        let success: Bool
        if let editing {
            success = await store.updateExpense(id: editing.id, payload: payload)
        } else {
            success = await store.addExpense(payload)
        }
        if success {
            onSaved()
            dismiss()
        }
    }
}

import SwiftUI

struct ExpensesView: View {
    @Environment(HouseStore.self) private var store
    @State private var showingAdd = false
    @State private var feedbackCount = 0

    var body: some View {
        NavigationStack {
            List {
                if store.expenses.isEmpty {
                    ContentUnavailableView(
                        "Sin compras este mes",
                        systemImage: "cart",
                        description: Text("Pulsa + para apuntar tu primera compra.")
                    )
                } else {
                    ForEach(store.expenses) { item in
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(item.title)
                                    .font(.body.weight(.medium))
                                Text("\(AppFormatters.categoryLabel(item.category)) · \(AppFormatters.displayDate(item.date))")
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                            }
                            Spacer()
                            Text(AppFormatters.formatEUR(item.amount))
                                .font(.subheadline.weight(.semibold))
                                .monospacedDigit()
                        }
                        .swipeActions {
                            Button(role: .destructive) {
                                Task { await store.deleteExpense(id: item.id) }
                            } label: {
                                Label("Eliminar", systemImage: "trash")
                            }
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
                AddExpenseSheet(onSaved: { feedbackCount += 1 })
            }
            .sensoryFeedback(.success, trigger: feedbackCount)
            .refreshable {
                await store.refreshAll()
            }
        }
    }
}

private struct AddExpenseSheet: View {
    @Environment(HouseStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    let onSaved: () -> Void

    @State private var title = ""
    @State private var amountText = ""
    @State private var category = "supermercado"
    @State private var date = Date()
    @State private var isSaving = false

    private let categories = ["supermercado", "hogar", "restaurantes", "transporte", "salud", "otros"]

    var body: some View {
        NavigationStack {
            Form {
                TextField("Concepto (ej. Mercadona, Farmacia)", text: $title)
                TextField("Importe (€)", text: $amountText)
                    .keyboardType(.decimalPad)
                Picker("Categoría", selection: $category) {
                    ForEach(categories, id: \.self) { cat in
                        Text(AppFormatters.categoryLabel(cat)).tag(cat)
                    }
                }
                DatePicker("Fecha", selection: $date, displayedComponents: .date)
            }
            .navigationTitle("Nueva compra")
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
            memberId: nil
        )
        if await store.addExpense(payload) {
            onSaved()
            dismiss()
        }
    }
}

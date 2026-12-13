import SwiftUI

struct SettingsView: View {
    @Environment(HouseStore.self) private var store
    @State private var showingAddIncome = false
    @State private var showingDeleteConfirm = false

    var body: some View {
        @Bindable var bindableStore = store

        NavigationStack {
            Form {
                Section("Ingresos mensuales del hogar") {
                    ForEach(store.incomes) { income in
                        HStack {
                            VStack(alignment: .leading) {
                                Text(income.title)
                                Text(income.isRecurring ? "Fijo mensual" : income.month)
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                            }
                            Spacer()
                            Text(AppFormatters.formatEUR(income.amount))
                                .foregroundStyle(AppTheme.emerald)
                                .monospacedDigit()
                        }
                        .swipeActions {
                            Button(role: .destructive) {
                                Task { await store.deleteIncome(id: income.id) }
                            } label: {
                                Label("Eliminar", systemImage: "trash")
                            }
                        }
                    }
                    Button("Añadir ingreso") {
                        showingAddIncome = true
                    }
                }

                Section("Cuenta Local") {
                    if let user = store.currentUser {
                        LabeledContent("Usuario", value: "\(user.name) (\(user.email))")
                    }
                    LabeledContent("Modo", value: "100% Local (Sin servidor)")
                    Button("Cerrar sesión", role: .destructive) {
                        Task { await store.logout() }
                    }
                    Button("Eliminar cuenta y datos", role: .destructive) {
                        showingDeleteConfirm = true
                    }
                }

                Section("Información y Privacidad") {
                    if let privacyURL = URL(string: "https://everfolk-studio.github.io/casa-gastos/privacy.html") {
                        Link("Política de Privacidad", destination: privacyURL)
                    }
                    if let supportURL = URL(string: "https://github.com/EverFolk-Studio/casa-gastos/issues") {
                        Link("Soporte y Ayuda", destination: supportURL)
                    }
                    if let contactURL = URL(string: "mailto:contact@everfolkstudio.es") {
                        Link("Contacto: contact@everfolkstudio.es", destination: contactURL)
                    }
                }
            }
            .navigationTitle("Ajustes")
            .sheet(isPresented: $showingAddIncome) {
                AddIncomeSheet()
            }
            .confirmationDialog(
                "¿Restablecer todos los datos locales?",
                isPresented: $showingDeleteConfirm,
                titleVisibility: .visible
            ) {
                Button("Borrar todos los datos", role: .destructive) {
                    Task { _ = await store.deleteAccount() }
                }
                Button("Cancelar", role: .cancel) {}
            } message: {
                Text("Se eliminarán todos los gastos fijos, compras e ingresos guardados en este dispositivo.")
            }
        }
    }
}

private struct AddIncomeSheet: View {
    @Environment(HouseStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    @State private var title = ""
    @State private var amountText = ""
    @State private var isRecurring = true

    var body: some View {
        NavigationStack {
            Form {
                TextField("Concepto (ej. Nómina)", text: $title)
                TextField("Importe (€)", text: $amountText)
                    .keyboardType(.decimalPad)
                Toggle("Ingreso fijo mensual", isOn: $isRecurring)
            }
            .navigationTitle("Nuevo ingreso")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancelar") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Guardar") {
                        Task {
                            guard let amount = Double(amountText.replacingOccurrences(of: ",", with: ".")),
                                  let listId = store.activeList?.id else { return }
                            let payload = CreateIncomePayload(
                                listId: listId,
                                title: title.trimmingCharacters(in: .whitespaces),
                                amount: amount,
                                memberId: nil,
                                month: store.selectedMonth,
                                isRecurring: isRecurring
                            )
                            if await store.addIncome(payload) {
                                dismiss()
                            }
                        }
                    }
                    .disabled(title.trimmingCharacters(in: .whitespaces).isEmpty || Double(amountText.replacingOccurrences(of: ",", with: ".")) == nil)
                }
            }
        }
    }
}

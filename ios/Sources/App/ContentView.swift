import SwiftUI

struct ContentView: View {
    @Environment(HouseStore.self) private var store

    var body: some View {
        @Bindable var bindableStore = store

        Group {
            if store.currentUser == nil {
                AuthView()
            } else {
                VStack(spacing: 0) {
                HStack(spacing: 10) {
                    if !store.lists.isEmpty {
                        Picker("Lista", selection: $bindableStore.selectedListId) {
                            ForEach(store.lists) { list in
                                Label(list.displayTitle(for: store.currentUser?.id), systemImage: list.appScope.systemImage)
                                    .tag(Optional(list.id))
                            }
                        }
                        .pickerStyle(.menu)
                        .onChange(of: store.selectedListId) { _, _ in
                            Task { await store.refreshAll() }
                        }
                    }

                    Spacer()

                    Text("Modo Local")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.secondary)
                }
                .padding(.horizontal)
                .padding(.vertical, 8)
                .background(.bar)

                TabView {
                        DashboardView()
                            .tabItem {
                                Label("Resumen", systemImage: "house.fill")
                            }

                        FixedLoansView()
                            .tabItem {
                                Label("Fijos", systemImage: "building.columns.fill")
                            }

                        ExpensesView()
                            .tabItem {
                                Label("Compras", systemImage: "cart.fill")
                            }

                        SettingsView()
                            .tabItem {
                                Label("Ingresos", systemImage: "eurosign.circle.fill")
                            }
                    }
                .tint(AppTheme.accent(for: store.selectedScope))
                }
            }
        }
        .fontDesign(.rounded)
        .task {
            await store.restoreSession()
        }
    }
}

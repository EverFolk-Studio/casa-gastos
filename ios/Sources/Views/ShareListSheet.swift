import SwiftUI

struct ShareListSheet: View {
    @Environment(HouseStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    @State private var inviteEmail = ""
    @State private var joinCode = ""
    @State private var newListName = ""
    @State private var newListKind = "casa"
    @State private var statusMessage: String?

    var body: some View {
        NavigationStack {
            Form {
                if let statusMessage {
                    Section {
                        Text(statusMessage)
                            .foregroundStyle(AppTheme.teal)
                            .font(.subheadline)
                    }
                }

                if let active = store.activeList {
                    Section("Lista actual: \(active.name)") {
                        HStack {
                            Text("Código de invitación")
                            Spacer()
                            Text(active.inviteCode)
                                .font(.headline.monospaced())
                                .foregroundStyle(AppTheme.cobalt)
                        }

                        if let members = active.members {
                            ForEach(members) { m in
                                HStack {
                                    Text(m.name)
                                    Spacer()
                                    Text(m.email ?? m.role)
                                        .font(.caption)
                                        .foregroundStyle(.secondary)
                                }
                            }
                        }

                        HStack {
                            TextField("Email de tu pareja o amigo", text: $inviteEmail)
                                .textInputAutocapitalization(.never)
                                .keyboardType(.emailAddress)
                            Button("Invitar") {
                                Task {
                                    if await store.invite(email: inviteEmail) {
                                        statusMessage = "Invitación enviada a \(inviteEmail)"
                                        inviteEmail = ""
                                    }
                                }
                            }
                            .buttonStyle(.borderedProminent)
                            .disabled(inviteEmail.isEmpty)
                        }
                    }
                }

                Section("Tus listas") {
                    ForEach(store.lists) { list in
                        let isOwner = list.ownerId == store.currentUser?.id
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(list.name).font(.body.weight(.semibold))
                                Text(isOwner ? "Tuya" : "De \(list.ownerName ?? "invitado")")
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                            }
                            Spacer()
                            if isOwner && store.lists.count > 1 {
                                Button(role: .destructive) {
                                    Task {
                                        if await store.deleteList(id: list.id) {
                                            statusMessage = "Lista eliminada."
                                        }
                                    }
                                } label: {
                                    Image(systemName: "trash")
                                }
                                .buttonStyle(.borderless)
                            }
                        }
                    }
                }

                Section("Unirse con código") {
                    HStack {
                        TextField("Código (ej. A1B2C3D4)", text: $joinCode)
                            .textInputAutocapitalization(.characters)
                        Button("Unirme") {
                            Task {
                                if await store.joinByCode(joinCode) {
                                    statusMessage = "Te has unido a la lista."
                                    joinCode = ""
                                }
                            }
                        }
                        .buttonStyle(.bordered)
                        .disabled(joinCode.isEmpty)
                    }
                }

                Section("Crear nueva lista") {
                    TextField("Nombre (ej. Piso Playa)", text: $newListName)
                    Picker("Tipo", selection: $newListKind) {
                        Text("Casa").tag("casa")
                        Text("Invernadero").tag("invernadero")
                        Text("Otro").tag("otro")
                    }
                    Button("Crear lista") {
                        Task {
                            if await store.createList(name: newListName, kind: newListKind) {
                                statusMessage = "Lista creada."
                                newListName = ""
                            }
                        }
                    }
                    .disabled(newListName.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
            .navigationTitle("Compartir y Listas")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Listo") { dismiss() }
                }
            }
        }
    }
}

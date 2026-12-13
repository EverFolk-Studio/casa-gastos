import SwiftUI

struct AuthView: View {
    @Environment(HouseStore.self) private var store
    @State private var isRegister = false
    @State private var name = ""
    @State private var email = ""
    @State private var password = ""
    @State private var isSubmitting = false

    var body: some View {
        @Bindable var bindableStore = store

        NavigationStack {
            Form {
                Section {
                    Picker("Modo", selection: $isRegister) {
                        Text("Iniciar sesión").tag(false)
                        Text("Crear cuenta").tag(true)
                    }
                    .pickerStyle(.segmented)
                }

                if let error = store.errorMessage {
                    Section {
                        Text(error)
                            .foregroundStyle(AppTheme.terracotta)
                            .font(.subheadline)
                    }
                }

                Section("Datos de cuenta") {
                    if isRegister {
                        TextField("Tu nombre", text: $name)
                    }
                    TextField("Email", text: $email)
                        .textInputAutocapitalization(.never)
                        .keyboardType(.emailAddress)
                        .autocorrectionDisabled()
                    SecureField("Contraseña (mín. 6 caracteres)", text: $password)
                }

                Section {
                    Button {
                        Task {
                            isSubmitting = true
                            defer { isSubmitting = false }
                            if isRegister {
                                _ = await store.register(name: name, email: email, password: password)
                            } else {
                                _ = await store.login(email: email, password: password)
                            }
                        }
                    } label: {
                        HStack {
                            Spacer()
                            Text(isSubmitting ? "Entrando..." : isRegister ? "Crear cuenta" : "Entrar")
                                .fontWeight(.semibold)
                            Spacer()
                        }
                    }
                    .disabled(isSubmitting || email.isEmpty || password.count < 6 || (isRegister && name.trimmingCharacters(in: .whitespaces).isEmpty))
                }
            }
            .navigationTitle("CasaGastos")
        }
    }
}

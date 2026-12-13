import Foundation

enum APIError: LocalizedError, Sendable {
    case invalidURL
    case unauthorized
    case serverError(String)
    case decodingFailed

    var errorDescription: String? {
        switch self {
        case .invalidURL:
            return "La URL del servidor no es válida."
        case .unauthorized:
            return "Sesión caducada. Inicia sesión de nuevo."
        case .serverError(let msg):
            return msg
        case .decodingFailed:
            return "No se pudo leer la respuesta del servidor."
        }
    }
}

struct APIClient: Sendable {
    let baseURLString: String
    let token: String

    private func makeURL(_ path: String, queryItems: [URLQueryItem] = []) throws -> URL {
        let trimmed = baseURLString.trimmingCharacters(in: .whitespacesAndNewlines).trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        guard var components = URLComponents(string: "\(trimmed)/api\(path)") else {
            throw APIError.invalidURL
        }
        if !queryItems.isEmpty {
            components.queryItems = queryItems
        }
        guard let url = components.url else {
            throw APIError.invalidURL
        }
        return url
    }

    private func send<T: Decodable>(_ path: String, queryItems: [URLQueryItem] = [], method: String = "GET", body: (any Encodable)? = nil) async throws -> T {
        let url = try makeURL(path, queryItems: queryItems)
        var req = URLRequest(url: url)
        req.httpMethod = method
        req.timeoutInterval = 10
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        if !token.isEmpty {
            req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        }
        if let body {
            req.httpBody = try JSONEncoder().encode(body)
        }

        let (data, response) = try await URLSession.shared.data(for: req)
        guard let http = response as? HTTPURLResponse else {
            throw APIError.serverError("Respuesta de red inválida")
        }
        if http.statusCode == 401 {
            throw APIError.unauthorized
        }
        if !(200...299).contains(http.statusCode) {
            if let errObj = try? JSONDecoder().decode([String: String].self, from: data), let msg = errObj["error"] {
                throw APIError.serverError(msg)
            }
            throw APIError.serverError("Error HTTP \(http.statusCode)")
        }
        do {
            return try JSONDecoder().decode(T.self, from: data)
        } catch {
            throw APIError.decodingFailed
        }
    }

    private func sendVoid(_ path: String, method: String, body: (any Encodable)? = nil) async throws {
        let url = try makeURL(path)
        var req = URLRequest(url: url)
        req.httpMethod = method
        req.timeoutInterval = 10
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        if !token.isEmpty {
            req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        }
        if let body {
            req.httpBody = try JSONEncoder().encode(body)
        }
        let (_, response) = try await URLSession.shared.data(for: req)
        guard let http = response as? HTTPURLResponse else {
            throw APIError.serverError("No se pudo completar la operación")
        }
        if http.statusCode == 401 { throw APIError.unauthorized }
        guard (200...299).contains(http.statusCode) else {
            throw APIError.serverError("No se pudo completar la operación")
        }
    }

    func register(name: String, email: String, password: String) async throws -> AuthResponse {
        try await send("/auth/register", method: "POST", body: ["name": name, "email": email, "password": password])
    }

    func login(email: String, password: String) async throws -> AuthResponse {
        try await send("/auth/login", method: "POST", body: ["email": email, "password": password])
    }

    func logout() async throws {
        try await sendVoid("/auth/logout", method: "POST")
    }

    func deleteAccount() async throws {
        try await sendVoid("/auth/account", method: "DELETE")
    }

    func fetchMe() async throws -> AuthResponse {
        try await send("/auth/me")
    }

    func createList(name: String, kind: String) async throws -> ExpenseList {
        try await send("/lists", method: "POST", body: ["name": name, "kind": kind])
    }

    func deleteList(id: Int) async throws {
        try await sendVoid("/lists/\(id)", method: "DELETE")
    }

    func inviteToList(listId: Int, email: String) async throws {
        try await sendVoid("/lists/\(listId)/invite", method: "POST", body: ["email": email])
    }

    func joinByCode(_ code: String) async throws -> ExpenseList {
        try await send("/lists/join", method: "POST", body: ["invite_code": code])
    }

    func acceptInvitation(id: Int) async throws {
        try await sendVoid("/invitations/\(id)/accept", method: "POST")
    }

    func declineInvitation(id: Int) async throws {
        try await sendVoid("/invitations/\(id)/decline", method: "POST")
    }

    func fetchSummary(month: String, listId: Int) async throws -> MonthlySummary {
        try await send("/summary", queryItems: [
            URLQueryItem(name: "month", value: month),
            URLQueryItem(name: "list_id", value: String(listId))
        ])
    }

    func fetchFixedExpenses(listId: Int) async throws -> [FixedExpense] {
        try await send("/fixed-expenses", queryItems: [
            URLQueryItem(name: "list_id", value: String(listId))
        ])
    }

    func createFixedExpense(_ payload: CreateFixedExpensePayload) async throws -> FixedExpense {
        try await send("/fixed-expenses", method: "POST", body: payload)
    }

    func deleteFixedExpense(id: Int) async throws {
        try await sendVoid("/fixed-expenses/\(id)", method: "DELETE")
    }

    func fetchExpenses(month: String, listId: Int) async throws -> [VariableExpense] {
        try await send("/expenses", queryItems: [
            URLQueryItem(name: "month", value: month),
            URLQueryItem(name: "list_id", value: String(listId))
        ])
    }

    func createExpense(_ payload: CreateVariableExpensePayload) async throws -> VariableExpense {
        try await send("/expenses", method: "POST", body: payload)
    }

    func deleteExpense(id: Int) async throws {
        try await sendVoid("/expenses/\(id)", method: "DELETE")
    }

    func fetchIncomes(month: String, listId: Int) async throws -> [Income] {
        try await send("/incomes", queryItems: [
            URLQueryItem(name: "month", value: month),
            URLQueryItem(name: "list_id", value: String(listId))
        ])
    }

    func createIncome(_ payload: CreateIncomePayload) async throws -> Income {
        try await send("/incomes", method: "POST", body: payload)
    }

    func deleteIncome(id: Int) async throws {
        try await sendVoid("/incomes/\(id)", method: "DELETE")
    }
}

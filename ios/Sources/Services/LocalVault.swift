import CryptoKit
import Foundation

struct LocalAccount: Codable, Sendable {
    let id: Int
    var name: String
    var email: String
    var salt: String
    var passwordHash: String

    static func makeSalt() -> String {
        var bytes = [UInt8](repeating: 0, count: 16)
        _ = SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes)
        return bytes.map { String(format: "%02x", $0) }.joined()
    }

    static func hashPassword(_ password: String, salt: String) -> String {
        let digest = SHA256.hash(data: Data((salt + password).utf8))
        return digest.map { String(format: "%02x", $0) }.joined()
    }
}

struct StoredFixedExpense: Codable, Sendable {
    let id: Int
    let listId: Int
    var name: String
    var category: String
    var amount: Double
    var billingDay: Int
    var frequency: String
    var memberId: Int?
    var isShared: Bool
    var isLoan: Bool
    var startDate: String?
    var endDate: String?
    var totalAmount: Double?
    var remainingOverride: Double?
    var isActive: Bool
    var notes: String?
}

struct StoredVariableExpense: Codable, Sendable {
    let id: Int
    let listId: Int
    var title: String
    var amount: Double
    var category: String
    var date: String
    var memberId: Int?
    var isShared: Bool
    var notes: String?
}

struct StoredIncome: Codable, Sendable {
    let id: Int
    let listId: Int
    var title: String
    var amount: Double
    var memberId: Int?
    var month: String
    var isRecurring: Bool
}

struct LocalCasaGastosData: Codable, Sendable {
    var nextId: Int
    var accounts: [LocalAccount] = []
    var activeAccountId: Int? = nil
    var lists: [ExpenseList]
    var fixedExpenses: [StoredFixedExpense]
    var expenses: [StoredVariableExpense]
    var incomes: [StoredIncome]

    static func initial() -> LocalCasaGastosData {
        LocalCasaGastosData(
            nextId: 10,
            accounts: [],
            activeAccountId: nil,
            lists: [
                ExpenseList(id: 1, name: "Casa", kind: "casa", ownerId: 1, ownerName: "Local", inviteCode: "", role: "owner", members: nil),
                ExpenseList(id: 2, name: "Invernadero", kind: "invernadero", ownerId: 1, ownerName: "Local", inviteCode: "", role: "owner", members: nil)
            ],
            fixedExpenses: [],
            expenses: [],
            incomes: []
        )
    }
}

actor LocalCasaGastosVault {
    static let shared = LocalCasaGastosVault()

    private var fileURL: URL {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? FileManager.default.temporaryDirectory
        let dir = base.appendingPathComponent("CasaGastos", isDirectory: true)
        if !FileManager.default.fileExists(atPath: dir.path) {
            try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        }
        return dir.appendingPathComponent("vault.json")
    }

    func load() -> LocalCasaGastosData {
        guard FileManager.default.fileExists(atPath: fileURL.path),
              let data = try? Data(contentsOf: fileURL),
              let decoded = try? JSONDecoder().decode(LocalCasaGastosData.self, from: data),
              !decoded.lists.isEmpty else {
            let initial = LocalCasaGastosData.initial()
            save(initial)
            return initial
        }
        return decoded
    }

    func save(_ vault: LocalCasaGastosData) {
        if let data = try? JSONEncoder().encode(vault) {
            try? data.write(to: fileURL, options: [.atomic, .completeFileProtectionUnlessOpen])
        }
    }

    func reset() -> LocalCasaGastosData {
        let initial = LocalCasaGastosData.initial()
        save(initial)
        return initial
    }
}

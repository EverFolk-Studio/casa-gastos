import Foundation

enum AppScope: String, CaseIterable, Identifiable, Sendable {
    case casa
    case invernadero

    var id: String { rawValue }

    var title: String {
        switch self {
        case .casa: return "Casa"
        case .invernadero: return "Invernadero"
        }
    }

    var systemImage: String {
        switch self {
        case .casa: return "house.fill"
        case .invernadero: return "leaf.fill"
        }
    }
}

struct UserProfile: Codable, Identifiable, Sendable {
    let id: Int
    let name: String
    let email: String
}

struct ListMemberInfo: Codable, Identifiable, Sendable {
    let id: Int
    let name: String
    let email: String?
    let role: String
}

struct ExpenseList: Codable, Identifiable, Sendable, Hashable {
    let id: Int
    let name: String
    let kind: String
    let ownerId: Int
    let ownerName: String?
    let inviteCode: String
    let role: String?
    let members: [ListMemberInfo]?

    enum CodingKeys: String, CodingKey {
        case id, name, kind, role, members
        case ownerId = "owner_id"
        case ownerName = "owner_name"
        case inviteCode = "invite_code"
    }

    static func == (lhs: ExpenseList, rhs: ExpenseList) -> Bool { lhs.id == rhs.id }
    func hash(into hasher: inout Hasher) { hasher.combine(id) }

    var appScope: AppScope {
        kind == "invernadero" ? .invernadero : .casa
    }

    func displayTitle(for currentUserId: Int?) -> String {
        if let currentUserId, ownerId != currentUserId, let ownerName, !ownerName.isEmpty {
            return "\(name) (de \(ownerName))"
        }
        return name
    }
}

struct PendingInvitation: Codable, Identifiable, Sendable {
    let id: Int
    let listId: Int
    let listName: String
    let listKind: String
    let invitedByName: String

    enum CodingKeys: String, CodingKey {
        case id
        case listId = "list_id"
        case listName = "list_name"
        case listKind = "list_kind"
        case invitedByName = "invited_by_name"
    }
}

struct AuthResponse: Codable, Sendable {
    let token: String?
    let user: UserProfile
    let lists: [ExpenseList]
    let invitations: [PendingInvitation]
}

struct Member: Codable, Identifiable, Sendable, Hashable {
    let id: Int
    var name: String
    var color: String
}

struct Income: Codable, Identifiable, Sendable {
    let id: Int
    var title: String
    var amount: Double
    var memberId: Int?
    var month: String
    var isRecurring: Bool

    enum CodingKeys: String, CodingKey {
        case id, title, amount, month
        case memberId = "member_id"
        case isRecurring = "is_recurring"
    }
}

struct FixedExpense: Codable, Identifiable, Sendable {
    let id: Int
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
    var monthlyEquivalent: Double
    var nextBillingDate: String
    var daysUntil: Int
    var monthsRemaining: Int?
    var remainingAmount: Double?
    var progressPercent: Double?

    enum CodingKeys: String, CodingKey {
        case id, name, category, amount, frequency, notes
        case billingDay = "billing_day"
        case memberId = "member_id"
        case isShared = "is_shared"
        case isLoan = "is_loan"
        case startDate = "start_date"
        case endDate = "end_date"
        case totalAmount = "total_amount"
        case remainingOverride = "remaining_override"
        case isActive = "is_active"
        case monthlyEquivalent = "monthly_equivalent"
        case nextBillingDate = "next_billing_date"
        case daysUntil = "days_until"
        case monthsRemaining = "months_remaining"
        case remainingAmount = "remaining_amount"
        case progressPercent = "progress_percent"
    }
}

struct VariableExpense: Codable, Identifiable, Sendable {
    let id: Int
    var title: String
    var amount: Double
    var category: String
    var date: String
    var memberId: Int?
    var isShared: Bool
    var notes: String?

    enum CodingKeys: String, CodingKey {
        case id, title, amount, category, date, notes
        case memberId = "member_id"
        case isShared = "is_shared"
    }
}

struct CategoryTotal: Codable, Identifiable, Sendable {
    var id: String { category }
    let category: String
    let total: Double
}

struct MemberStat: Codable, Identifiable, Sendable {
    let id: Int
    let name: String
    let color: String
    let income: Double
    let paidTotal: Double

    enum CodingKeys: String, CodingKey {
        case id, name, color, income
        case paidTotal = "paid_total"
    }
}

struct SummaryTotals: Codable, Sendable {
    let income: Double
    let fixed: Double
    let variable: Double
    let spent: Double
    let available: Double
    let debtRemaining: Double

    enum CodingKeys: String, CodingKey {
        case income, fixed, variable, spent, available
        case debtRemaining = "debt_remaining"
    }
}

struct MonthlySummary: Codable, Sendable {
    let month: String
    let totals: SummaryTotals
    let categories: [CategoryTotal]
    let upcomingBills: [FixedExpense]
    let loans: [FixedExpense]
    let members: [MemberStat]

    enum CodingKeys: String, CodingKey {
        case month, totals, categories, loans, members
        case upcomingBills = "upcoming_bills"
    }
}

struct CreateFixedExpensePayload: Encodable, Sendable {
    let listId: Int
    let name: String
    let category: String
    let amount: Double
    let billingDay: Int
    let frequency: String
    let memberId: Int?
    let isShared: Bool
    let isLoan: Bool
    let startDate: String?
    let endDate: String?
    let totalAmount: Double?

    enum CodingKeys: String, CodingKey {
        case name, category, amount, frequency
        case listId = "list_id"
        case billingDay = "billing_day"
        case memberId = "member_id"
        case isShared = "is_shared"
        case isLoan = "is_loan"
        case startDate = "start_date"
        case endDate = "end_date"
        case totalAmount = "total_amount"
    }
}

struct CreateVariableExpensePayload: Encodable, Sendable {
    let listId: Int
    let title: String
    let amount: Double
    let category: String
    let date: String
    let memberId: Int?

    enum CodingKeys: String, CodingKey {
        case title, amount, category, date
        case listId = "list_id"
        case memberId = "member_id"
    }
}

struct CreateIncomePayload: Encodable, Sendable {
    let listId: Int
    let title: String
    let amount: Double
    let memberId: Int?
    let month: String
    let isRecurring: Bool

    enum CodingKeys: String, CodingKey {
        case title, amount, month
        case listId = "list_id"
        case memberId = "member_id"
        case isRecurring = "is_recurring"
    }
}

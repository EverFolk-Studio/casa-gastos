import Foundation
import Observation

@MainActor
@Observable
final class HouseStore {
    var serverURL: String {
        didSet { UserDefaults.standard.set(serverURL, forKey: "casagastos_server_url") }
    }
    var authToken: String {
        didSet { KeychainHelper.saveToken(authToken) }
    }

    var currentUser: UserProfile? = nil
    var lists: [ExpenseList] = []
    var invitations: [PendingInvitation] = []
    var selectedListId: Int?
    var selectedMonth: String = AppFormatters.currentMonthString()

    var summary: MonthlySummary?
    var fixedExpenses: [FixedExpense] = []
    var expenses: [VariableExpense] = []
    var incomes: [Income] = []
    var isLoading = false
    var errorMessage: String?

    private var vault = LocalCasaGastosData.initial()

    var activeList: ExpenseList? {
        lists.first(where: { $0.id == selectedListId }) ?? lists.first
    }

    var selectedScope: AppScope {
        activeList?.appScope ?? .casa
    }

    init() {
        self.serverURL = UserDefaults.standard.string(forKey: "casagastos_server_url") ?? ""
        self.authToken = ""
    }

    func restoreSession() async {
        vault = await LocalCasaGastosVault.shared.load()
        invitations = []
        if let activeId = vault.activeAccountId,
           let account = vault.accounts.first(where: { $0.id == activeId }) {
            currentUser = UserProfile(id: account.id, name: account.name, email: account.email)
            lists = vault.lists
            if selectedListId == nil || !lists.contains(where: { $0.id == selectedListId }) {
                selectedListId = lists.first?.id
            }
            await refreshAll()
        } else {
            currentUser = nil
            lists = []
            selectedListId = nil
            summary = nil
        }
    }

    func login(email: String, password: String) async -> Bool {
        errorMessage = nil
        vault = await LocalCasaGastosVault.shared.load()
        let normalized = email.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard let account = vault.accounts.first(where: { $0.email.lowercased() == normalized }) else {
            errorMessage = "No existe ninguna cuenta con ese email en este dispositivo."
            return false
        }
        let expected = LocalAccount.hashPassword(password, salt: account.salt)
        guard expected == account.passwordHash else {
            errorMessage = "Contraseña incorrecta."
            return false
        }
        vault.activeAccountId = account.id
        await LocalCasaGastosVault.shared.save(vault)
        currentUser = UserProfile(id: account.id, name: account.name, email: account.email)
        lists = vault.lists
        selectedListId = lists.first?.id
        await refreshAll()
        return true
    }

    func register(name: String, email: String, password: String) async -> Bool {
        errorMessage = nil
        vault = await LocalCasaGastosVault.shared.load()
        let cleanName = name.trimmingCharacters(in: .whitespacesAndNewlines)
        let normalizedEmail = email.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard !cleanName.isEmpty, !normalizedEmail.isEmpty, password.count >= 6 else {
            errorMessage = "Introduce nombre, email válido y contraseña de al menos 6 caracteres."
            return false
        }
        if vault.accounts.contains(where: { $0.email.lowercased() == normalizedEmail }) {
            errorMessage = "Ya existe una cuenta con ese email."
            return false
        }
        let newId = vault.nextId
        vault.nextId += 1
        let salt = LocalAccount.makeSalt()
        let account = LocalAccount(
            id: newId,
            name: cleanName,
            email: normalizedEmail,
            salt: salt,
            passwordHash: LocalAccount.hashPassword(password, salt: salt)
        )
        vault.accounts.append(account)
        vault.activeAccountId = newId
        await LocalCasaGastosVault.shared.save(vault)
        currentUser = UserProfile(id: account.id, name: account.name, email: account.email)
        lists = vault.lists
        selectedListId = lists.first?.id
        await refreshAll()
        return true
    }

    func logout() async {
        vault.activeAccountId = nil
        await LocalCasaGastosVault.shared.save(vault)
        currentUser = nil
        lists = []
        selectedListId = nil
        summary = nil
    }

    func deleteAccount() async -> Bool {
        vault = await LocalCasaGastosVault.shared.reset()
        currentUser = nil
        lists = []
        selectedListId = nil
        summary = nil
        return true
    }

    func invite(email: String) async -> Bool { false }
    func joinByCode(_ code: String) async -> Bool { false }
    func acceptInvitation(id: Int) async {}
    func declineInvitation(id: Int) async {}

    func createList(name: String, kind: String) async -> Bool {
        let newId = vault.nextId
        vault.nextId += 1
        let list = ExpenseList(id: newId, name: name, kind: kind, ownerId: 1, ownerName: "Local", inviteCode: "", role: "owner", members: nil)
        vault.lists.append(list)
        await LocalCasaGastosVault.shared.save(vault)
        lists = vault.lists
        selectedListId = newId
        await refreshAll()
        return true
    }

    func deleteList(id: Int) async -> Bool {
        guard vault.lists.count > 1 else {
            errorMessage = "Debe existir al menos una lista."
            return false
        }
        vault.lists.removeAll { $0.id == id }
        vault.fixedExpenses.removeAll { $0.listId == id }
        vault.expenses.removeAll { $0.listId == id }
        vault.incomes.removeAll { $0.listId == id }
        await LocalCasaGastosVault.shared.save(vault)
        lists = vault.lists
        if selectedListId == id {
            selectedListId = lists.first?.id
        }
        await refreshAll()
        return true
    }

    func shiftMonth(by delta: Int) async {
        let f = DateFormatter()
        f.dateFormat = "yyyy-MM"
        guard let current = f.date(from: selectedMonth),
              let next = Calendar.current.date(byAdding: .month, value: delta, to: current) else { return }
        selectedMonth = f.string(from: next)
        await refreshAll()
    }

    func refreshAll() async {
        guard let listId = activeList?.id else { return }
        isLoading = true
        errorMessage = nil
        defer { isLoading = false }

        let listFixed = vault.fixedExpenses
            .filter { $0.listId == listId && $0.isActive }
            .map { makeFixedExpense($0) }
        let listExpenses = vault.expenses
            .filter { $0.listId == listId && $0.date.hasPrefix(selectedMonth) }
            .sorted { $0.date > $1.date }
            .map {
                VariableExpense(
                    id: $0.id,
                    title: $0.title,
                    amount: $0.amount,
                    category: $0.category,
                    date: $0.date,
                    memberId: $0.memberId,
                    isShared: $0.isShared,
                    notes: $0.notes
                )
            }
        let listIncomes = vault.incomes
            .filter { $0.listId == listId && ($0.isRecurring || $0.month == selectedMonth) }
            .map {
                Income(
                    id: $0.id,
                    title: $0.title,
                    amount: $0.amount,
                    memberId: $0.memberId,
                    month: $0.month,
                    isRecurring: $0.isRecurring
                )
            }

        fixedExpenses = listFixed
        expenses = listExpenses
        incomes = listIncomes

        let totalIncome = listIncomes.reduce(0) { $0 + $1.amount }
        let commonFixed = listFixed.filter { $0.isShared }.reduce(0) { $0 + $1.monthlyEquivalent }
        let personalFixed = listFixed.filter { !$0.isShared }.reduce(0) { $0 + $1.monthlyEquivalent }
        let commonVariable = listExpenses.filter { $0.isShared }.reduce(0) { $0 + $1.amount }
        let personalVariable = listExpenses.filter { !$0.isShared }.reduce(0) { $0 + $1.amount }
        let totalFixed = listFixed.reduce(0) { $0 + $1.monthlyEquivalent }
        let totalVariable = listExpenses.reduce(0) { $0 + $1.amount }
        let totalSpent = totalFixed + totalVariable
        let available = totalIncome - totalSpent
        let loans = listFixed.filter { $0.isLoan }
        let debtRemaining = loans.reduce(0) { $0 + ($1.remainingAmount ?? 0) }

        var catMap: [String: Double] = [:]
        for item in listFixed {
            catMap[item.category, default: 0] += item.monthlyEquivalent
        }
        for item in listExpenses {
            catMap[item.category, default: 0] += item.amount
        }
        let categories = catMap
            .map { CategoryTotal(category: $0.key, total: $0.value) }
            .sorted { $0.total > $1.total }

        let upcoming = listFixed.sorted { $0.daysUntil < $1.daysUntil }

        summary = MonthlySummary(
            month: selectedMonth,
            totals: SummaryTotals(
                income: totalIncome,
                fixed: totalFixed,
                variable: totalVariable,
                spent: totalSpent,
                available: available,
                debtRemaining: debtRemaining,
                commonFixed: commonFixed,
                personalFixed: personalFixed,
                commonVariable: commonVariable,
                personalVariable: personalVariable
            ),
            categories: categories,
            upcomingBills: upcoming,
            loans: loans,
            members: []
        )
    }

    func addFixedExpense(_ payload: CreateFixedExpensePayload) async -> Bool {
        let newId = vault.nextId
        vault.nextId += 1
        let item = StoredFixedExpense(
            id: newId,
            listId: payload.listId,
            name: payload.name,
            category: payload.category,
            amount: payload.amount,
            billingDay: payload.billingDay,
            frequency: payload.frequency,
            memberId: payload.memberId,
            isShared: payload.isShared,
            isLoan: payload.isLoan,
            startDate: payload.startDate,
            endDate: payload.endDate,
            totalAmount: payload.totalAmount,
            remainingOverride: nil,
            isActive: true,
            notes: nil
        )
        vault.fixedExpenses.append(item)
        await LocalCasaGastosVault.shared.save(vault)
        await refreshAll()
        return true
    }

    func deleteFixedExpense(id: Int) async {
        vault.fixedExpenses.removeAll { $0.id == id }
        await LocalCasaGastosVault.shared.save(vault)
        await refreshAll()
    }

    func addExpense(_ payload: CreateVariableExpensePayload) async -> Bool {
        let newId = vault.nextId
        vault.nextId += 1
        let item = StoredVariableExpense(
            id: newId,
            listId: payload.listId,
            title: payload.title,
            amount: payload.amount,
            category: payload.category,
            date: payload.date,
            memberId: payload.memberId,
            isShared: payload.isShared,
            notes: nil
        )
        vault.expenses.append(item)
        await LocalCasaGastosVault.shared.save(vault)
        await refreshAll()
        return true
    }

    func deleteExpense(id: Int) async {
        vault.expenses.removeAll { $0.id == id }
        await LocalCasaGastosVault.shared.save(vault)
        await refreshAll()
    }

    func updateFixedExpense(id: Int, payload: CreateFixedExpensePayload) async -> Bool {
        if let index = vault.fixedExpenses.firstIndex(where: { $0.id == id }) {
            var updated = vault.fixedExpenses[index]
            updated.name = payload.name
            updated.category = payload.category
            updated.amount = payload.amount
            updated.billingDay = payload.billingDay
            updated.frequency = payload.frequency
            updated.memberId = payload.memberId
            updated.isShared = payload.isShared
            updated.isLoan = payload.isLoan
            updated.startDate = payload.startDate
            updated.endDate = payload.endDate
            updated.totalAmount = payload.totalAmount
            vault.fixedExpenses[index] = updated
            await LocalCasaGastosVault.shared.save(vault)
            await refreshAll()
            return true
        }
        return false
    }

    func updateExpense(id: Int, payload: CreateVariableExpensePayload) async -> Bool {
        if let index = vault.expenses.firstIndex(where: { $0.id == id }) {
            var updated = vault.expenses[index]
            updated.title = payload.title
            updated.amount = payload.amount
            updated.category = payload.category
            updated.date = payload.date
            updated.memberId = payload.memberId
            updated.isShared = payload.isShared
            vault.expenses[index] = updated
            await LocalCasaGastosVault.shared.save(vault)
            await refreshAll()
            return true
        }
        return false
    }

    func addIncome(_ payload: CreateIncomePayload) async -> Bool {
        let newId = vault.nextId
        vault.nextId += 1
        let item = StoredIncome(
            id: newId,
            listId: payload.listId,
            title: payload.title,
            amount: payload.amount,
            memberId: payload.memberId,
            month: payload.month,
            isRecurring: payload.isRecurring
        )
        vault.incomes.append(item)
        await LocalCasaGastosVault.shared.save(vault)
        await refreshAll()
        return true
    }

    func deleteIncome(id: Int) async {
        vault.incomes.removeAll { $0.id == id }
        await LocalCasaGastosVault.shared.save(vault)
        await refreshAll()
    }

    // MARK: - Local Calculations

    private func makeFixedExpense(_ s: StoredFixedExpense) -> FixedExpense {
        let divisor: Double
        switch s.frequency {
        case "bimonthly": divisor = 2.0
        case "quarterly": divisor = 3.0
        case "annual": divisor = 12.0
        default: divisor = 1.0
        }
        let monthlyEq = s.amount / divisor

        let cal = Calendar.current
        let now = Date()
        let todayStart = cal.startOfDay(for: now)
        let comps = cal.dateComponents([.year, .month], from: todayStart)
        var targetComps = DateComponents(year: comps.year, month: comps.month, day: min(max(1, s.billingDay), 28))
        var nextDate = cal.date(from: targetComps) ?? todayStart
        if nextDate < todayStart {
            nextDate = cal.date(byAdding: .month, value: 1, to: nextDate) ?? nextDate
        }
        let daysUntil = cal.dateComponents([.day], from: todayStart, to: nextDate).day ?? 0

        let iso = DateFormatter()
        iso.dateFormat = "yyyy-MM-dd"
        let nextBillingStr = iso.string(from: nextDate)

        var monthsRemaining: Int? = nil
        var remainingAmount: Double? = s.remainingOverride
        var progressPercent: Double? = nil

        if s.isLoan {
            if let endStr = s.endDate, let endD = iso.date(from: endStr) {
                let m = max(0, cal.dateComponents([.month], from: todayStart, to: endD).month ?? 0)
                monthsRemaining = m
                if remainingAmount == nil {
                    remainingAmount = Double(m) * monthlyEq
                }
            } else if let total = s.totalAmount, remainingAmount == nil {
                remainingAmount = total
            }
            if let total = s.totalAmount, total > 0, let rem = remainingAmount {
                progressPercent = max(0, min(100, ((total - rem) / total) * 100))
            }
        }

        return FixedExpense(
            id: s.id,
            name: s.name,
            category: s.category,
            amount: s.amount,
            billingDay: s.billingDay,
            frequency: s.frequency,
            memberId: s.memberId,
            isShared: s.isShared,
            isLoan: s.isLoan,
            startDate: s.startDate,
            endDate: s.endDate,
            totalAmount: s.totalAmount,
            remainingOverride: s.remainingOverride,
            isActive: s.isActive,
            notes: s.notes,
            monthlyEquivalent: monthlyEq,
            nextBillingDate: nextBillingStr,
            daysUntil: daysUntil,
            monthsRemaining: monthsRemaining,
            remainingAmount: remainingAmount,
            progressPercent: progressPercent
        )
    }
}

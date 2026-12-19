import Foundation
import Testing
@testable import CasaGastos

@Suite("CasaGastos Model & Formatter Tests")
struct CasaGastosTests {
    @Test("Display date formats ISO dates to DD/MM/YYYY")
    func displayDateFormatsCorrectly() {
        #expect(AppFormatters.displayDate("2026-12-06") == "06/12/2026")
        #expect(AppFormatters.displayDate(nil) == "—")
    }

    @Test("Category and frequency labels return Spanish copy")
    func labelsReturnSpanish() {
        #expect(AppFormatters.categoryLabel("hipoteca") == "Hipoteca")
        #expect(AppFormatters.categoryLabel("supermercado") == "Supermercado")
        #expect(AppFormatters.frequencyLabel("bimonthly") == "Bimestral")
    }

    @Test("MonthlySummary decodes loan metrics from backend JSON")
    func decodesSummaryPayload() throws {
        let json = """
        {
          "month": "2026-12",
          "totals": { "income": 3000, "fixed": 900, "variable": 150, "spent": 1050, "available": 1950, "debt_remaining": 12000 },
          "categories": [{ "category": "hipoteca", "total": 700 }],
          "upcoming_bills": [],
          "loans": [{
            "id": 1, "name": "Préstamo Coche", "category": "prestamo", "amount": 250,
            "billing_day": 10, "frequency": "monthly", "member_id": 1, "is_shared": true,
            "is_loan": true, "start_date": "2024-01-10", "end_date": "2028-01-10",
            "total_amount": 12000, "remaining_override": null, "is_active": true, "notes": "",
            "monthly_equivalent": 250, "next_billing_date": "2026-12-10", "days_until": 4,
            "months_remaining": 14, "remaining_amount": 3500, "progress_percent": 70.8
          }],
          "members": [{ "id": 1, "name": "Óscar", "color": "#1B6B4A", "income": 2000, "paid_total": 250 }]
        }
        """
        let data = Data(json.utf8)
        let decoded = try JSONDecoder().decode(MonthlySummary.self, from: data)
        #expect(decoded.totals.available == 1950)
        #expect(decoded.loans.first?.monthsRemaining == 14)
        #expect(decoded.loans.first?.remainingAmount == 3500)
    }

    @Test("SummaryTotals common/personal totals decode from JSON")
    func decodesCommonPersonalTotals() throws {
        let json = """
        {
          "income": 3000, "fixed": 900, "variable": 150, "spent": 1050, "available": 1950, "debt_remaining": 12000,
          "common_fixed": 500, "personal_fixed": 400, "common_variable": 80, "personal_variable": 70
        }
        """
        let data = Data(json.utf8)
        let decoded = try JSONDecoder().decode(SummaryTotals.self, from: data)
        #expect(decoded.commonFixed == 500)
        #expect(decoded.personalFixed == 400)
        #expect(decoded.commonVariable == 80)
        #expect(decoded.personalVariable == 70)
        #expect(decoded.commonTotal == 580)
        #expect(decoded.personalTotal == 470)
    }

    @Test("SummaryTotals decodes without common/personal fields (backward compat)")
    func decodesSummaryTotalsWithoutNewFields() throws {
        let json = """
        {
          "income": 3000, "fixed": 900, "variable": 150, "spent": 1050, "available": 1950, "debt_remaining": 12000
        }
        """
        let data = Data(json.utf8)
        let decoded = try JSONDecoder().decode(SummaryTotals.self, from: data)
        #expect(decoded.commonFixed == 0)
        #expect(decoded.personalFixed == 0)
        #expect(decoded.commonVariable == 0)
        #expect(decoded.personalVariable == 0)
        #expect(decoded.commonTotal == 0)
        #expect(decoded.personalTotal == 0)
    }

    @MainActor
    @Test("HouseStore adds, edits, and computes common/personal sums independently")
    func houseStoreCommonPersonalAndEdit() async throws {
        let store = HouseStore()
        store.lists = [
            ExpenseList(id: 1, name: "Casa", kind: "casa", ownerId: 1, ownerName: "Local", inviteCode: "", role: "owner", members: nil)
        ]
        store.selectedListId = 1
        store.selectedMonth = "2026-12"

        let fixedShared = CreateFixedExpensePayload(
            listId: 1, name: "Hipoteca", category: "hipoteca", amount: 600, billingDay: 1,
            frequency: "monthly", memberId: nil, isShared: true, isLoan: false,
            startDate: nil, endDate: nil, totalAmount: nil
        )
        let fixedPersonal = CreateFixedExpensePayload(
            listId: 1, name: "Gimnasio", category: "otros", amount: 45, billingDay: 5,
            frequency: "monthly", memberId: nil, isShared: false, isLoan: false,
            startDate: nil, endDate: nil, totalAmount: nil
        )
        #expect(await store.addFixedExpense(fixedShared))
        #expect(await store.addFixedExpense(fixedPersonal))

        let varShared = CreateVariableExpensePayload(
            listId: 1, title: "Supermercado", amount: 120, category: "supermercado",
            date: "2026-12-10", memberId: nil, isShared: true
        )
        let varPersonal = CreateVariableExpensePayload(
            listId: 1, title: "Café", amount: 15, category: "restaurantes",
            date: "2026-12-11", memberId: nil, isShared: false
        )
        #expect(await store.addExpense(varShared))
        #expect(await store.addExpense(varPersonal))

        let fixedIds = store.fixedExpenses.map(\.id)
        let expenseIds = store.expenses.map(\.id)
        #expect(fixedIds.count >= 2)
        #expect(expenseIds.count >= 2)

        // Edit amounts on added items
        if let gym = store.fixedExpenses.first(where: { $0.name == "Gimnasio" }) {
            let editFixed = CreateFixedExpensePayload(
                listId: 1, name: "Gimnasio", category: "otros", amount: 55, billingDay: 5,
                frequency: "monthly", memberId: nil, isShared: false, isLoan: false,
                startDate: nil, endDate: nil, totalAmount: nil
            )
            #expect(await store.updateFixedExpense(id: gym.id, payload: editFixed))
        }
        if let coffee = store.expenses.first(where: { $0.title == "Café" }) {
            let editVar = CreateVariableExpensePayload(
                listId: 1, title: "Café", amount: 25, category: "restaurantes",
                date: "2026-12-11", memberId: nil, isShared: false
            )
            #expect(await store.updateExpense(id: coffee.id, payload: editVar))
        }

        let totals = try #require(store.summary?.totals)
        #expect(totals.commonFixed >= 600)
        #expect(totals.personalFixed >= 55)
        #expect(totals.commonVariable >= 120)
        #expect(totals.personalVariable >= 25)
        #expect(totals.commonTotal == totals.commonFixed + totals.commonVariable)
        #expect(totals.personalTotal == totals.personalFixed + totals.personalVariable)
    }
}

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
}

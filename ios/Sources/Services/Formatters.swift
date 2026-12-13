import Foundation
import SwiftUI

enum AppFormatters {
    static let euro: NumberFormatter = {
        let f = NumberFormatter()
        f.numberStyle = .currency
        f.currencyCode = "EUR"
        f.locale = Locale(identifier: "es_ES")
        return f
    }()

    static func formatEUR(_ value: Double) -> String {
        euro.string(from: NSNumber(value: value)) ?? String(format: "%.2f €", value)
    }

    static func currentMonthString() -> String {
        let f = DateFormatter()
        f.dateFormat = "yyyy-MM"
        return f.string(from: Date())
    }

    static func isoDateString(from date: Date) -> String {
        let f = DateFormatter()
        f.dateFormat = "yyyy-MM-dd"
        return f.string(from: date)
    }

    static func displayDate(_ iso: String?) -> String {
        guard let iso, iso.count == 10 else { return "—" }
        let parts = iso.split(separator: "-")
        guard parts.count == 3 else { return iso }
        return "\(parts[2])/\(parts[1])/\(parts[0])"
    }

    static func categoryLabel(_ id: String) -> String {
        switch id {
        case "hipoteca": return "Hipoteca"
        case "prestamo": return "Préstamo"
        case "suministros": return "Suministros"
        case "seguros": return "Seguros"
        case "suscripciones": return "Suscripciones"
        case "supermercado": return "Supermercado"
        case "hogar": return "Hogar"
        case "restaurantes": return "Restaurantes"
        case "transporte": return "Transporte"
        case "salud": return "Salud"
        default: return "Otros"
        }
    }

    static func frequencyLabel(_ freq: String) -> String {
        switch freq {
        case "bimonthly": return "Bimestral"
        case "quarterly": return "Trimestral"
        case "annual": return "Anual"
        default: return "Mensual"
        }
    }
}

enum AppTheme {
    static let cobalt = Color(red: 0.039, green: 0.400, blue: 0.761)
    static let cobaltLight = Color(red: 0.145, green: 0.388, blue: 0.922)
    static let teal = Color(red: 0.051, green: 0.580, blue: 0.533)
    static let tealLight = Color(red: 0.063, green: 0.725, blue: 0.506)
    static let softBackground = Color(uiColor: .systemGroupedBackground)
    static let softCard = Color(uiColor: .secondarySystemGroupedBackground)
    static let emerald = cobalt
    static let terracotta = Color(red: 0.937, green: 0.267, blue: 0.267)
    static let ochre = Color(red: 0.851, green: 0.467, blue: 0.024)

    static func heroGradient(for scope: AppScope) -> LinearGradient {
        let colors = scope == .casa ? [cobalt, cobaltLight] : [teal, tealLight]
        return LinearGradient(colors: colors, startPoint: .topLeading, endPoint: .bottomTrailing)
    }

    static func accent(for scope: AppScope) -> Color {
        scope == .casa ? cobalt : teal
    }
}

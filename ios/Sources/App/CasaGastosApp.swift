import SwiftUI

@main
struct CasaGastosApp: App {
    @State private var store = HouseStore()

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environment(store)
        }
    }
}

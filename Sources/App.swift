import SwiftUI

final class NativeRouter: ObservableObject {
    static let shared = NativeRouter()

    @Published var showAdhkar = false

    private init() {}
}

@main
struct QuranApp: App {
    @ObservedObject private var router = NativeRouter.shared

    init() {
        Session.playback()
    }

    var body: some Scene {
        WindowGroup {
            WebHost()
                .ignoresSafeArea(.keyboard)
                .background(Color(red: 0.039, green: 0.059, blue: 0.075).ignoresSafeArea())
                .preferredColorScheme(.dark)
                .fullScreenCover(isPresented: $router.showAdhkar) {
                    AdhkarHomeView()
                }
        }
    }
}

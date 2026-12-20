import SwiftUI

final class NativeRouter: ObservableObject {
    static let shared = NativeRouter()

    @Published var showAdhkar = false
    @Published var showMore = false

    private init() {}
}

@main
struct QuranApp: App {
    @ObservedObject private var router = NativeRouter.shared
    @Environment(\.scenePhase) private var scenePhase

    init() {
        Session.playback()
        NotificationRouter.shared.install()
        QuranNotifications.shared.rescheduleAll()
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
                .fullScreenCover(isPresented: $router.showMore) {
                    QuranMoreView()
                }
                .onChange(of: scenePhase) { phase in
                    if phase == .active, ReminderSettings.shared.notificationsEnabled {
                        QuranNotifications.shared.rescheduleAll()
                    }
                }
        }
    }
}

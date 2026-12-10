import SwiftUI

@main
struct QuranApp: App {
    init() {
        Session.playback()
    }

    var body: some Scene {
        WindowGroup {
            WebHost()
                .ignoresSafeArea(.keyboard)
                .background(Color(red: 0.039, green: 0.059, blue: 0.075).ignoresSafeArea())
                .preferredColorScheme(.dark)
        }
    }
}

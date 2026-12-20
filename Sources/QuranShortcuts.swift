import AppIntents
import Foundation

@available(iOS 16.0, *)
struct OpenAdhkarIntent: AppIntent {
    static var title: LocalizedStringResource = "افتح الأذكار"
    static var description = IntentDescription("يفتح صفحة الأذكار في تطبيق القرآن الكريم.")
    static var openAppWhenRun: Bool = true

    @MainActor
    func perform() async throws -> some IntentResult {
        NativeRouter.shared.showMore = false
        NativeRouter.shared.showAdhkar = true
        return .result()
    }
}

@available(iOS 16.0, *)
struct OpenWirdIntent: AppIntent {
    static var title: LocalizedStringResource = "افتح الورد والختمة"
    static var description = IntentDescription("يفتح متابعة الورد اليومي والختمة والتنبيهات في تطبيق القرآن الكريم.")
    static var openAppWhenRun: Bool = true

    @MainActor
    func perform() async throws -> some IntentResult {
        NativeRouter.shared.showAdhkar = false
        NativeRouter.shared.showMore = true
        return .result()
    }
}

@available(iOS 16.0, *)
struct QuranAppShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: OpenAdhkarIntent(),
            phrases: [
                "افتح الأذكار في \(.applicationName)",
                "أذكار \(.applicationName)",
            ],
            shortTitle: "الأذكار",
            systemImageName: "sparkles"
        )
        AppShortcut(
            intent: OpenWirdIntent(),
            phrases: [
                "افتح وردي في \(.applicationName)",
                "افتح الختمة في \(.applicationName)",
            ],
            shortTitle: "الورد والختمة",
            systemImageName: "book.closed.fill"
        )
    }
}

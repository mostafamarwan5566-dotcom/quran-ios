import Combine
import Foundation

struct AdhkarSearchResult: Identifiable {
    let id: String
    let category: AdhkarCategory
    let item: AdhkarItem
}

final class AdhkarStore: ObservableObject {
    static let shared = AdhkarStore()

    static let presetApps = [
        "إنستجرام", "تيك توك", "يوتيوب", "فيسبوك", "واتساب",
        "إكس (تويتر)", "سناب شات", "نتفليكس", "ريديت", "ألعاب"
    ]

    @Published private(set) var doneToday: Set<String>
    @Published var blockedApps: [String]
    @Published private(set) var focusCount: Int
    @Published private(set) var focusStreak: Int
    @Published private(set) var lastFocusDay: String

    private let defaults = UserDefaults.standard
    private var dayKey: String

    private init() {
        dayKey = AdhkarStore.dayKey()
        doneToday = Set(defaults.stringArray(forKey: "adhkar.done.\(dayKey)") ?? [])
        blockedApps = defaults.stringArray(forKey: "adhkar.blockedApps") ?? []
        focusCount = defaults.integer(forKey: "adhkar.focusCount")
        focusStreak = defaults.integer(forKey: "adhkar.focusStreak")
        lastFocusDay = defaults.string(forKey: "adhkar.lastFocusDay") ?? ""
    }

    static func dayKey(_ date: Date = Date()) -> String {
        let formatter = DateFormatter()
        formatter.calendar = Calendar(identifier: .gregorian)
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.dateFormat = "yyyyMMdd"
        return formatter.string(from: date)
    }

    func refreshDay() {
        let current = AdhkarStore.dayKey()
        guard current != dayKey else { return }
        dayKey = current
        doneToday = Set(defaults.stringArray(forKey: "adhkar.done.\(dayKey)") ?? [])
    }

    /// Re-reads persisted values after a backup restore.
    func reloadFromDefaults() {
        dayKey = AdhkarStore.dayKey()
        doneToday = Set(defaults.stringArray(forKey: "adhkar.done.\(dayKey)") ?? [])
        blockedApps = defaults.stringArray(forKey: "adhkar.blockedApps") ?? []
        focusCount = defaults.integer(forKey: "adhkar.focusCount")
        focusStreak = defaults.integer(forKey: "adhkar.focusStreak")
        lastFocusDay = defaults.string(forKey: "adhkar.lastFocusDay") ?? ""
    }

    private func composite(_ categoryID: String, _ itemID: String) -> String {
        "\(categoryID)|\(itemID)"
    }

    func isDone(categoryID: String, itemID: String) -> Bool {
        doneToday.contains(composite(categoryID, itemID))
    }

    func doneCount(categoryID: String, itemIDs: [String]) -> Int {
        itemIDs.reduce(0) { $0 + (doneToday.contains(composite(categoryID, $1)) ? 1 : 0) }
    }

    func markDone(categoryID: String, itemID: String) {
        refreshDay()
        let key = composite(categoryID, itemID)
        guard !doneToday.contains(key) else { return }
        doneToday = doneToday.union([key])
        defaults.set(Array(doneToday), forKey: "adhkar.done.\(dayKey)")
    }

    func markCategoryDone(categoryID: String, itemIDs: [String]) {
        refreshDay()
        var updated = doneToday
        for itemID in itemIDs {
            updated.insert(composite(categoryID, itemID))
        }
        doneToday = updated
        defaults.set(Array(updated), forKey: "adhkar.done.\(dayKey)")
    }

    func toggleBlockedApp(_ app: String) {
        var updated = blockedApps
        if let index = updated.firstIndex(of: app) {
            updated.remove(at: index)
        } else {
            updated.append(app)
        }
        blockedApps = updated
        defaults.set(updated, forKey: "adhkar.blockedApps")
    }

    func addBlockedApp(_ raw: String) {
        let app = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !app.isEmpty, !blockedApps.contains(app) else { return }
        blockedApps = blockedApps + [app]
        defaults.set(blockedApps, forKey: "adhkar.blockedApps")
    }

    func registerFocusCompleted() {
        focusCount += 1
        let today = AdhkarStore.dayKey()
        if lastFocusDay != today {
            let yesterdayDate = Calendar.current.date(byAdding: .day, value: -1, to: Date()) ?? Date()
            let yesterday = AdhkarStore.dayKey(yesterdayDate)
            focusStreak = lastFocusDay == yesterday ? focusStreak + 1 : 1
            lastFocusDay = today
            defaults.set(focusStreak, forKey: "adhkar.focusStreak")
            defaults.set(lastFocusDay, forKey: "adhkar.lastFocusDay")
        }
        defaults.set(focusCount, forKey: "adhkar.focusCount")
    }

    static func normalize(_ text: String) -> String {
        var result = text
        let removals: Set<Character> = [
            "\u{064B}", "\u{064C}", "\u{064D}", "\u{064E}", "\u{064F}",
            "\u{0650}", "\u{0651}", "\u{0652}", "\u{0653}", "\u{0654}",
            "\u{0655}", "\u{0670}", "\u{0640}", "\u{06E5}", "\u{06E6}"
        ]
        result.removeAll { removals.contains($0) }
        let map: [Character: String] = [
            "أ": "ا", "إ": "ا", "آ": "ا", "ٱ": "ا",
            "ة": "ه", "ى": "ي", "ؤ": "و", "ئ": "ي", "ء": ""
        ]
        result = result.map { map[$0] ?? String($0) }.joined()
        return result.lowercased()
    }

    static func search(_ query: String) -> [AdhkarSearchResult] {
        let normalized = normalize(query).trimmingCharacters(in: .whitespacesAndNewlines)
        guard !normalized.isEmpty else { return [] }
        let tokens = normalized.split(separator: " ").map(String.init)
        guard !tokens.isEmpty else { return [] }

        var results: [AdhkarSearchResult] = []
        for category in AdhkarData.categories {
            let categoryText = normalize(
                "اذكار " + category.title + " " + category.keywords + " " + category.subtitle
            )
            for item in category.items {
                let haystack = categoryText + " " + normalize(item.text + " " + (item.virtue ?? "") + " " + item.source)
                if tokens.allSatisfy({ haystack.contains($0) }) {
                    results.append(AdhkarSearchResult(id: "\(category.id)|\(item.id)", category: category, item: item))
                }
            }
        }
        return results
    }
}

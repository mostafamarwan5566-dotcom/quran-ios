import Combine
import Foundation
import UserNotifications

final class ReminderSettings: ObservableObject {
    static let shared = ReminderSettings()

    private let defaults = UserDefaults.standard
    private var isLoading = false

    @Published var notificationsEnabled: Bool { didSet { persistIfNeeded() } }
    @Published var morningEnabled: Bool { didSet { persistIfNeeded() } }
    @Published var morningTime: Date { didSet { persistIfNeeded() } }
    @Published var eveningEnabled: Bool { didSet { persistIfNeeded() } }
    @Published var eveningTime: Date { didSet { persistIfNeeded() } }
    @Published var sleepEnabled: Bool { didSet { persistIfNeeded() } }
    @Published var sleepTime: Date { didSet { persistIfNeeded() } }
    @Published var wirdEnabled: Bool { didSet { persistIfNeeded() } }
    @Published var wirdTime: Date { didSet { persistIfNeeded() } }
    @Published private(set) var wirdReminderText: String

    private init() {
        notificationsEnabled = defaults.bool(forKey: "reminder.notifications.enabled")
        morningEnabled = defaults.object(forKey: "reminder.morning.enabled") as? Bool ?? true
        morningTime = ReminderSettings.loadTime(hourKey: "reminder.morning.hour", minuteKey: "reminder.morning.minute", defaultHour: 7, defaultMinute: 0)
        eveningEnabled = defaults.object(forKey: "reminder.evening.enabled") as? Bool ?? true
        eveningTime = ReminderSettings.loadTime(hourKey: "reminder.evening.hour", minuteKey: "reminder.evening.minute", defaultHour: 18, defaultMinute: 0)
        sleepEnabled = defaults.object(forKey: "reminder.sleep.enabled") as? Bool ?? false
        sleepTime = ReminderSettings.loadTime(hourKey: "reminder.sleep.hour", minuteKey: "reminder.sleep.minute", defaultHour: 22, defaultMinute: 0)
        wirdEnabled = defaults.object(forKey: "reminder.wird.enabled") as? Bool ?? true
        wirdTime = ReminderSettings.loadTime(hourKey: "reminder.wird.hour", minuteKey: "reminder.wird.minute", defaultHour: 20, defaultMinute: 0)
        wirdReminderText = defaults.string(forKey: "reminder.wird.text") ?? ""
    }

    private static func loadTime(hourKey: String, minuteKey: String, defaultHour: Int, defaultMinute: Int) -> Date {
        let defaults = UserDefaults.standard
        let hour = defaults.object(forKey: hourKey) as? Int ?? defaultHour
        let minute = defaults.object(forKey: minuteKey) as? Int ?? defaultMinute
        var comps = Calendar.current.dateComponents([.year, .month, .day], from: Date())
        comps.hour = max(0, min(23, hour))
        comps.minute = max(0, min(59, minute))
        comps.second = 0
        return Calendar.current.date(from: comps) ?? Date()
    }

    private func persistIfNeeded() {
        guard !isLoading else { return }
        defaults.set(notificationsEnabled, forKey: "reminder.notifications.enabled")
        defaults.set(morningEnabled, forKey: "reminder.morning.enabled")
        saveTime(morningTime, prefix: "reminder.morning")
        defaults.set(eveningEnabled, forKey: "reminder.evening.enabled")
        saveTime(eveningTime, prefix: "reminder.evening")
        defaults.set(sleepEnabled, forKey: "reminder.sleep.enabled")
        saveTime(sleepTime, prefix: "reminder.sleep")
        defaults.set(wirdEnabled, forKey: "reminder.wird.enabled")
        saveTime(wirdTime, prefix: "reminder.wird")
        QuranNotifications.shared.scheduleReschedule()
    }

    private func saveTime(_ date: Date, prefix: String) {
        let comps = Calendar.current.dateComponents([.hour, .minute], from: date)
        defaults.set(comps.hour ?? 0, forKey: "\(prefix).hour")
        defaults.set(comps.minute ?? 0, forKey: "\(prefix).minute")
    }

    func reloadFromDefaults() {
        isLoading = true
        notificationsEnabled = defaults.bool(forKey: "reminder.notifications.enabled")
        morningEnabled = defaults.object(forKey: "reminder.morning.enabled") as? Bool ?? true
        morningTime = ReminderSettings.loadTime(hourKey: "reminder.morning.hour", minuteKey: "reminder.morning.minute", defaultHour: 7, defaultMinute: 0)
        eveningEnabled = defaults.object(forKey: "reminder.evening.enabled") as? Bool ?? true
        eveningTime = ReminderSettings.loadTime(hourKey: "reminder.evening.hour", minuteKey: "reminder.evening.minute", defaultHour: 18, defaultMinute: 0)
        sleepEnabled = defaults.object(forKey: "reminder.sleep.enabled") as? Bool ?? false
        sleepTime = ReminderSettings.loadTime(hourKey: "reminder.sleep.hour", minuteKey: "reminder.sleep.minute", defaultHour: 22, defaultMinute: 0)
        wirdEnabled = defaults.object(forKey: "reminder.wird.enabled") as? Bool ?? true
        wirdTime = ReminderSettings.loadTime(hourKey: "reminder.wird.hour", minuteKey: "reminder.wird.minute", defaultHour: 20, defaultMinute: 0)
        wirdReminderText = defaults.string(forKey: "reminder.wird.text") ?? ""
        isLoading = false
    }

    func setWirdReminder(text: String) {
        let cleaned = String(text.trimmingCharacters(in: .whitespacesAndNewlines).prefix(420))
        guard !cleaned.isEmpty else { return }
        if cleaned != wirdReminderText {
            wirdReminderText = cleaned
            defaults.set(cleaned, forKey: "reminder.wird.text")
        }
        QuranNotifications.shared.scheduleReschedule()
    }
}

final class QuranNotifications {
    static let shared = QuranNotifications()

    private let center = UNUserNotificationCenter.current()
    private let settings = ReminderSettings.shared
    private var rescheduleWork: DispatchWorkItem?

    private init() {}

    func requestAuthorization(_ completion: @escaping (Bool) -> Void) {
        center.requestAuthorization(options: [.alert, .sound, .badge]) { granted, _ in
            DispatchQueue.main.async {
                completion(granted)
            }
        }
    }

    func currentAuthorizationStatus(_ completion: @escaping (UNAuthorizationStatus) -> Void) {
        center.getNotificationSettings { notificationSettings in
            DispatchQueue.main.async {
                completion(notificationSettings.authorizationStatus)
            }
        }
    }

    func scheduleReschedule() {
        rescheduleWork?.cancel()
        let work = DispatchWorkItem { [weak self] in
            self?.rescheduleAll()
        }
        rescheduleWork = work
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.45, execute: work)
    }

    func rescheduleAll() {
        center.removeAllPendingNotificationRequests()
        guard settings.notificationsEnabled else { return }
        scheduleAdhkarSlot(
            idPrefix: "quran.adhkar.morning",
            title: "أذكار الصباح",
            categoryID: "morning",
            enabled: settings.morningEnabled,
            time: settings.morningTime
        )
        scheduleAdhkarSlot(
            idPrefix: "quran.adhkar.evening",
            title: "أذكار المساء",
            categoryID: "evening",
            enabled: settings.eveningEnabled,
            time: settings.eveningTime
        )
        scheduleAdhkarSlot(
            idPrefix: "quran.adhkar.sleep",
            title: "أذكار النوم",
            categoryID: "sleep",
            enabled: settings.sleepEnabled,
            time: settings.sleepTime
        )
        scheduleWird()
    }

    private func scheduleAdhkarSlot(idPrefix: String, title: String, categoryID: String, enabled: Bool, time: Date) {
        guard enabled else { return }
        let comps = Calendar.current.dateComponents([.hour, .minute], from: time)
        let hour = comps.hour ?? 7
        let minute = comps.minute ?? 0
        let bodies = adhkarBodies(categoryID: categoryID)
        for weekday in 1...7 {
            let content = UNMutableNotificationContent()
            content.title = title
            content.body = bodies[(weekday - 1) % max(bodies.count, 1)] ?? "حان وقت \(title) — اضغط لقراءتها."
            content.sound = .default
            content.userInfo = ["route": "adhkar"]
            var dateComps = DateComponents()
            dateComps.weekday = weekday
            dateComps.hour = hour
            dateComps.minute = minute
            let trigger = UNCalendarNotificationTrigger(dateMatching: dateComps, repeats: true)
            let request = UNNotificationRequest(identifier: "\(idPrefix).\(weekday)", content: content, trigger: trigger)
            center.add(request, withCompletionHandler: nil)
        }
    }

    private func scheduleWird() {
        guard settings.wirdEnabled else { return }
        let content = UNMutableNotificationContent()
        content.title = "وردك اليوم من القرآن"
        let reminder = settings.wirdReminderText.trimmingCharacters(in: .whitespacesAndNewlines)
        content.body = reminder.isEmpty ? "افتح التطبيق واقرأ وردك اليوم — ولو آية." : reminder
        content.sound = .default
        content.userInfo = ["route": "more"]
        let comps = Calendar.current.dateComponents([.hour, .minute], from: settings.wirdTime)
        var dateComps = DateComponents()
        dateComps.hour = comps.hour ?? 20
        dateComps.minute = comps.minute ?? 0
        let trigger = UNCalendarNotificationTrigger(dateMatching: dateComps, repeats: true)
        let request = UNNotificationRequest(identifier: "quran.wird.daily", content: content, trigger: trigger)
        center.add(request, withCompletionHandler: nil)
    }

    private func adhkarBodies(categoryID: String) -> [String] {
        guard let category = AdhkarData.category(id: categoryID) else { return [] }
        let short = category.items.filter { item in
            let length = item.text.count
            return length > 10 && length <= 230
        }
        let chosen = short.isEmpty ? category.items : short
        return chosen.map { item in
            var body = item.text
            if body.count > 260 {
                body = String(body.prefix(257)) + "…"
            }
            let source = item.source.trimmingCharacters(in: .whitespacesAndNewlines)
            if source.isEmpty {
                return body
            }
            return body + "\n— " + source
        }
    }
}

final class NotificationRouter: NSObject, UNUserNotificationCenterDelegate {
    static let shared = NotificationRouter()

    private override init() {
        super.init()
    }

    func install() {
        UNUserNotificationCenter.current().delegate = self
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification, withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        completionHandler([.banner, .sound, .list])
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse, withCompletionHandler completionHandler: @escaping () -> Void) {
        let route = response.notification.request.content.userInfo["route"] as? String ?? ""
        DispatchQueue.main.async {
            if route == "adhkar" {
                NativeRouter.shared.showMore = false
                NativeRouter.shared.showAdhkar = true
            } else if route == "more" {
                NativeRouter.shared.showAdhkar = false
                NativeRouter.shared.showMore = true
            }
        }
        completionHandler()
    }
}

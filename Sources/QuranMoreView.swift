import SwiftUI
import UIKit

struct QuranMoreView: View {
    @Environment(\.dismiss) private var dismiss
    @ObservedObject private var reminders = ReminderSettings.shared
    @ObservedObject private var backup = BackupManager.shared

    @State private var khatma: [String: Any] = [:]
    @State private var startExpanded = false
    @State private var startDays = 30
    @State private var fromCurrent = false
    @State private var showImporter = false
    @State private var backupShare: BackupSharePayload?
    @State private var alertMessage: String?

    private let dayOptions = [7, 10, 15, 20, 30, 40, 60, 90, 120]

    private var khatmaActive: Bool {
        (khatma["active"] as? Bool) ?? ((khatma["active"] as? NSNumber)?.boolValue ?? false)
    }

    private var khatmaPercent: Double {
        (khatma["percent"] as? Double) ?? ((khatma["percent"] as? NSNumber)?.doubleValue ?? 0)
    }

    private var khatmaTodayPercent: Double {
        (khatma["todayPercent"] as? Double) ?? ((khatma["todayPercent"] as? NSNumber)?.doubleValue ?? 0)
    }

    private var khatmaLines: [String] {
        khatma["lines"] as? [String] ?? []
    }

    private var khatmaDoneCount: Int {
        (khatma["doneCount"] as? NSNumber)?.intValue ?? 0
    }

    var body: some View {
        NavigationStack {
            ZStack {
                AdhkarBackground()
                ScrollView {
                    VStack(spacing: 14) {
                        header
                        khatmaCard
                        notificationsCard
                        backupCard
                        shortcutsCard
                    }
                    .padding(16)
                    .padding(.bottom, 26)
                }
            }
            .toolbar(.hidden, for: .navigationBar)
        }
        .environment(\.layoutDirection, .rightToLeft)
        .preferredColorScheme(.dark)
        .onAppear {
            refreshKhatma()
        }
        .sheet(isPresented: $showImporter) {
            BackupDocumentPicker(onPick: { url in
                showImporter = false
                restoreBackup(from: url)
            }, onCancel: {
                showImporter = false
            })
            .ignoresSafeArea()
        }
        .sheet(item: $backupShare) { payload in
            BackupShareSheet(items: [payload.url])
        }
        .alert("تنبيه", isPresented: Binding(
            get: { alertMessage != nil },
            set: { if !$0 { alertMessage = nil } }
        )) {
            Button("تمام", role: .cancel) { alertMessage = nil }
        } message: {
            Text(alertMessage ?? "")
        }
    }

    // MARK: - Header

    private var header: some View {
        HStack(spacing: 10) {
            Button {
                dismiss()
            } label: {
                Image(systemName: "xmark")
                    .font(.system(size: 15, weight: .bold))
                    .foregroundColor(.white)
                    .frame(width: 36, height: 36)
                    .background(AdhkarTheme.row, in: Circle())
            }
            VStack(alignment: .leading, spacing: 2) {
                Text("وردي وتنبيهاتي")
                    .font(.title3.weight(.heavy))
                    .foregroundColor(.white)
                Text("الختمة • تنبيهات محلية • نسخ احتياطي ومزامنة")
                    .font(.caption)
                    .foregroundColor(AdhkarTheme.muted)
            }
            Spacer()
        }
        .padding(.top, 8)
    }

    // MARK: - Khatma

    private var khatmaCard: some View {
        card {
            sectionTitle("الورد والختمة", systemImage: "book.closed.fill", color: AdhkarTheme.gold)
            if khatmaActive {
                HStack {
                    Text("تقدّم الختمة")
                        .font(.footnote.weight(.semibold))
                        .foregroundColor(.white)
                    Spacer()
                    Text("\(Int(min(max(khatmaPercent, 0), 1) * 100))٪")
                        .font(.footnote.weight(.bold).monospacedDigit())
                        .foregroundColor(AdhkarTheme.gold)
                }
                progressBar(khatmaPercent, color: AdhkarTheme.gold)
                HStack {
                    Text("ورد اليوم")
                        .font(.caption.weight(.semibold))
                        .foregroundColor(AdhkarTheme.muted)
                    Spacer()
                    Text("\(Int(min(max(khatmaTodayPercent, 0), 1) * 100))٪")
                        .font(.caption.weight(.bold).monospacedDigit())
                        .foregroundColor(AdhkarTheme.accent)
                }
                progressBar(khatmaTodayPercent, color: AdhkarTheme.accent)
                if !khatmaLines.isEmpty {
                    VStack(alignment: .leading, spacing: 6) {
                        ForEach(Array(khatmaLines.enumerated()), id: \.offset) { _, line in
                            HStack(alignment: .top, spacing: 6) {
                                Circle()
                                    .fill(AdhkarTheme.accent.opacity(0.8))
                                    .frame(width: 5, height: 5)
                                    .padding(.top, 6)
                                Text(line)
                                    .font(.caption)
                                    .foregroundColor(.white.opacity(0.88))
                                    .fixedSize(horizontal: false, vertical: true)
                            }
                        }
                    }
                }
                if khatmaDoneCount > 0 {
                    Text("ختمات مكتملة: \(khatmaDoneCount)")
                        .font(.caption2)
                        .foregroundColor(AdhkarTheme.muted)
                }
                HStack(spacing: 10) {
                    Button {
                        QuranWebBridge.openWird()
                        dismiss()
                    } label: {
                        Label("افتح تبويب الورد", systemImage: "book")
                            .font(.footnote.weight(.bold))
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 10)
                            .background(AdhkarTheme.accent.opacity(0.16), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                            .foregroundColor(AdhkarTheme.accent)
                    }
                    .buttonStyle(.plain)

                    Button {
                        withAnimation(.easeInOut(duration: 0.2)) { startExpanded.toggle() }
                    } label: {
                        Label("ختمة جديدة", systemImage: "arrow.counterclockwise")
                            .font(.footnote.weight(.bold))
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 10)
                            .background(Color.white.opacity(0.07), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                            .foregroundColor(.white)
                    }
                    .buttonStyle(.plain)
                }
            } else {
                Text("مفيش ختمة شغالة حاليًا. ابدأ ختمة وحدد عدد الأيام، والتطبيق يتابع معاك الورد اليومي ويبعتلك تنبيه محلي في الوقت اللي تختاره.")
                    .font(.footnote)
                    .foregroundColor(AdhkarTheme.muted)
                    .fixedSize(horizontal: false, vertical: true)
                if khatmaDoneCount > 0 {
                    Text("ختمات مكتملة: \(khatmaDoneCount)")
                        .font(.caption2)
                        .foregroundColor(AdhkarTheme.muted)
                }
            }

            if startExpanded || !khatmaActive {
                VStack(spacing: 10) {
                    Toggle(isOn: $fromCurrent) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text("ابدأ من موضعي الحالي في المصحف")
                                .font(.footnote.weight(.semibold))
                                .foregroundColor(.white)
                            Text("لو مقفول هتبدأ من أول المصحف (الفاتحة).")
                                .font(.caption2)
                                .foregroundColor(AdhkarTheme.muted)
                        }
                    }
                    .tint(AdhkarTheme.accent)

                    HStack {
                        Text("مدة الختمة")
                            .font(.footnote.weight(.semibold))
                            .foregroundColor(.white)
                        Spacer()
                        Menu {
                            ForEach(dayOptions, id: \.self) { days in
                                Button {
                                    startDays = days
                                } label: {
                                    HStack {
                                        Text("\(days) يوم")
                                        if startDays == days {
                                            Image(systemName: "checkmark")
                                        }
                                    }
                                }
                            }
                        } label: {
                            HStack(spacing: 6) {
                                Text("\(startDays) يوم")
                                    .font(.footnote.weight(.bold))
                                Image(systemName: "chevron.down")
                                    .font(.caption2.weight(.bold))
                            }
                            .foregroundColor(AdhkarTheme.gold)
                            .padding(.horizontal, 12)
                            .padding(.vertical, 8)
                            .background(AdhkarTheme.gold.opacity(0.12), in: Capsule())
                        }
                    }

                    Button {
                        startKhatma()
                    } label: {
                        Label("ابدأ الختمة", systemImage: "play.fill")
                            .font(.footnote.weight(.bold))
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 11)
                            .background(AdhkarTheme.gold.opacity(0.18), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                            .foregroundColor(AdhkarTheme.gold)
                    }
                    .buttonStyle(.plain)
                }
                .padding(.top, 2)
            }
        }
    }

    // MARK: - Notifications

    private var notificationsCard: some View {
        card {
            sectionTitle("التنبيهات المحلية", systemImage: "bell.badge.fill", color: AdhkarTheme.accent)
            Text("تنبيهات تعمل على الجهاز نفسه بدون إنترنت وبدون سيرفر: أذكار الصباح والمساء والنوم (متنوعة على أيام الأسبوع) وتذكير يومي بورد الختمة.")
                .font(.caption)
                .foregroundColor(AdhkarTheme.muted)
                .fixedSize(horizontal: false, vertical: true)

            Toggle(isOn: Binding(
                get: { reminders.notificationsEnabled },
                set: { setNotifications($0) }
            )) {
                Label("تفعيل التنبيهات", systemImage: "bell.fill")
                    .font(.subheadline.weight(.bold))
                    .foregroundColor(.white)
            }
            .tint(AdhkarTheme.accent)

            if reminders.notificationsEnabled {
                Divider().background(AdhkarTheme.stroke)
                reminderRow(title: "أذكار الصباح", systemImage: "sunrise.fill", enabled: $reminders.morningEnabled, time: $reminders.morningTime)
                reminderRow(title: "أذكار المساء", systemImage: "sunset.fill", enabled: $reminders.eveningEnabled, time: $reminders.eveningTime)
                reminderRow(title: "أذكار النوم", systemImage: "moon.stars.fill", enabled: $reminders.sleepEnabled, time: $reminders.sleepTime)
                reminderRow(title: "تذكير الورد اليومي", systemImage: "book.fill", enabled: $reminders.wirdEnabled, time: $reminders.wirdTime)
                if !reminders.wirdReminderText.isEmpty {
                    Text("نص تذكير الورد: \(reminders.wirdReminderText)")
                        .font(.caption2)
                        .foregroundColor(AdhkarTheme.muted)
                        .fixedSize(horizontal: false, vertical: true)
                }
                Text("لو التنبيهات مش واصلة: إعدادات الآيفون ← الإشعارات ← القرآن الكريم ← فعّل «السماح بالإشعارات».")
                    .font(.caption2)
                    .foregroundColor(AdhkarTheme.muted)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
    }

    private func reminderRow(title: String, systemImage: String, enabled: Binding<Bool>, time: Binding<Date>) -> some View {
        VStack(spacing: 8) {
            Toggle(isOn: enabled) {
                Label(title, systemImage: systemImage)
                    .font(.footnote.weight(.semibold))
                    .foregroundColor(.white)
            }
            .tint(AdhkarTheme.accent)
            if enabled.wrappedValue {
                HStack {
                    Text("الوقت")
                        .font(.caption)
                        .foregroundColor(AdhkarTheme.muted)
                    Spacer()
                    DatePicker("", selection: time, displayedComponents: .hourAndMinute)
                        .labelsHidden()
                        .environment(\.layoutDirection, .leftToRight)
                        .colorScheme(.dark)
                }
                .padding(.horizontal, 10)
                .padding(.vertical, 6)
                .background(AdhkarTheme.row, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
            }
        }
    }

    // MARK: - Backup & sync

    private var backupCard: some View {
        card {
            sectionTitle("النسخ الاحتياطي والمزامنة", systemImage: "icloud.and.arrow.up", color: AdhkarTheme.accent2)
            Text("نسخة واحدة بتشمل كل حاجة: المظهر، القارئ، العلامات، الختمة والورد، الأذكار، وإعدادات التنبيهات. احفظها من زر المشاركة إلى iCloud Drive أو «الملفات» أو AirDrop، وعلى أي جهاز تاني اضغط «استيراد نسخة» واختار الملف — كده إعداداتك متنقلة بين أجهزتك بدون سيرفر.")
                .font(.caption)
                .foregroundColor(AdhkarTheme.muted)
                .fixedSize(horizontal: false, vertical: true)

            HStack(spacing: 10) {
                Button {
                    saveBackup()
                } label: {
                    Label("حفظ نسخة احتياطية", systemImage: "square.and.arrow.up")
                        .font(.footnote.weight(.bold))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 10)
                        .background(AdhkarTheme.accent2.opacity(0.16), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                        .foregroundColor(AdhkarTheme.accent2)
                }
                .buttonStyle(.plain)
                .disabled(backup.isBusy)

                Button {
                    showImporter = true
                } label: {
                    Label("استيراد نسخة", systemImage: "square.and.arrow.down")
                        .font(.footnote.weight(.bold))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 10)
                        .background(Color.white.opacity(0.07), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                        .foregroundColor(.white)
                }
                .buttonStyle(.plain)
                .disabled(backup.isBusy)
            }

            if backup.isBusy {
                HStack(spacing: 8) {
                    ProgressView().controlSize(.small)
                    Text("جاري تجهيز النسخة…")
                        .font(.caption)
                        .foregroundColor(AdhkarTheme.muted)
                }
            }

            if let last = backup.lastBackupDate {
                Text("آخر نسخة احتياطية: \(Self.dateFormatter.string(from: last))")
                    .font(.caption2)
                    .foregroundColor(AdhkarTheme.muted)
            }
        }
    }

    // MARK: - Shortcuts

    private var shortcutsCard: some View {
        card {
            sectionTitle("اختصارات Siri وتطبيق «اختصارات»", systemImage: "sparkles", color: AdhkarTheme.gold)
            Text("التطبيق فيه أوامر جاهزة تظهر تلقائيًا في تطبيق «اختصارات» ← القرآن الكريم: «افتح الأذكار» و«افتح الورد والختمة». تقدر تضيفهم لشاشة الآيفون الرئيسية أو تشغّلهم بنداء Siri: «افتح الأذكار في القرآن الكريم».")
                .font(.caption)
                .foregroundColor(AdhkarTheme.muted)
                .fixedSize(horizontal: false, vertical: true)
            Button {
                if let url = URL(string: "shortcuts://") {
                    UIApplication.shared.open(url, options: [:], completionHandler: nil)
                }
            } label: {
                Label("فتح تطبيق اختصارات", systemImage: "square.stack.3d.up.fill")
                    .font(.footnote.weight(.bold))
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 10)
                    .background(AdhkarTheme.gold.opacity(0.14), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                    .foregroundColor(AdhkarTheme.gold)
            }
            .buttonStyle(.plain)
        }
    }

    // MARK: - Helpers

    private func card<Content: View>(@ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            content()
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(AdhkarTheme.card, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 20, style: .continuous)
                .stroke(AdhkarTheme.stroke, lineWidth: 1)
        )
    }

    private func sectionTitle(_ title: String, systemImage: String, color: Color) -> some View {
        Label(title, systemImage: systemImage)
            .font(.subheadline.weight(.heavy))
            .foregroundColor(color)
    }

    private func progressBar(_ ratio: Double, color: Color) -> some View {
        let clamped = min(max(ratio, 0), 1)
        return GeometryReader { geometry in
            ZStack(alignment: .leading) {
                Capsule().fill(Color.white.opacity(0.08))
                Capsule()
                    .fill(color)
                    .frame(width: max(5, geometry.size.width * CGFloat(clamped)))
            }
        }
        .frame(height: 8)
    }

    private func refreshKhatma() {
        QuranWebBridge.fetchKhatma { status in
            khatma = status
            applyReminder(from: status)
        }
    }

    private func startKhatma() {
        QuranWebBridge.startKhatma(days: startDays, fromCurrent: fromCurrent) { status in
            khatma = status
            applyReminder(from: status)
            if (status["active"] as? Bool) == true || ((status["active"] as? NSNumber)?.boolValue ?? false) {
                withAnimation(.easeInOut(duration: 0.2)) { startExpanded = false }
            }
        }
    }

    private func applyReminder(from status: [String: Any]) {
        if let reminder = status["reminder"] as? String, !reminder.isEmpty {
            ReminderSettings.shared.setWirdReminder(text: reminder)
        }
    }

    private func setNotifications(_ enabled: Bool) {
        if !enabled {
            reminders.notificationsEnabled = false
            return
        }
        QuranNotifications.shared.requestAuthorization { granted in
            if granted {
                reminders.notificationsEnabled = true
                QuranNotifications.shared.rescheduleAll()
            } else {
                reminders.notificationsEnabled = false
                alertMessage = "الإشعارات مش مفعّلة. افتح إعدادات الآيفون ← الإشعارات ← القرآن الكريم ← فعّل «السماح بالإشعارات»، وبعدين ارجع فعّل التنبيهات من هنا."
            }
        }
    }

    private func saveBackup() {
        BackupManager.shared.createBackup { url, error in
            if let url = url {
                backupShare = BackupSharePayload(url: url)
            } else {
                alertMessage = error ?? "تعذّر إنشاء النسخة الاحتياطية."
            }
        }
    }

    private func restoreBackup(from url: URL) {
        BackupManager.shared.restore(from: url) { _, message in
            alertMessage = message
            refreshKhatma()
        }
    }

    private static let dateFormatter: DateFormatter = {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "ar_EG")
        formatter.dateStyle = .medium
        formatter.timeStyle = .short
        return formatter
    }()
}

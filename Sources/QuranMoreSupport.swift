import Combine
import Foundation
import SwiftUI
import UIKit
import UniformTypeIdentifiers
import WebKit

enum QuranWebBridge {
    static weak var webView: WKWebView?

    private static func parse(_ result: Any?) -> [String: Any] {
        if let str = result as? String,
           let data = str.data(using: .utf8),
           let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] {
            return obj
        }
        if let dict = result as? [String: Any] {
            return dict
        }
        return [:]
    }

    static func fetchKhatma(completion: @escaping ([String: Any]) -> Void) {
        guard let webView = webView else {
            completion([:])
            return
        }
        webView.evaluateJavaScript("JSON.stringify(window.quranKhatma && window.quranKhatma.status ? window.quranKhatma.status() : {active:false})") { result, _ in
            let parsed = parse(result)
            DispatchQueue.main.async { completion(parsed) }
        }
    }

    static func startKhatma(days: Int, fromCurrent: Bool, completion: @escaping ([String: Any]) -> Void) {
        guard let webView = webView else {
            completion([:])
            return
        }
        let script = "JSON.stringify(window.quranKhatma && window.quranKhatma.start ? window.quranKhatma.start(\(days), \(fromCurrent ? "true" : "false")) : {active:false})"
        webView.evaluateJavaScript(script) { result, _ in
            let parsed = parse(result)
            DispatchQueue.main.async { completion(parsed) }
        }
    }

    static func openWird() {
        webView?.evaluateJavaScript("window.quranKhatma && window.quranKhatma.openWird && window.quranKhatma.openWird()", completionHandler: nil)
    }
}

struct BackupSharePayload: Identifiable {
    let id = UUID()
    let url: URL
}

final class BackupManager: ObservableObject {
    static let shared = BackupManager()

    @Published var isBusy = false
    @Published var statusMessage: String?
    @Published private(set) var lastBackupDate: Date?

    private let defaults = UserDefaults.standard
    private let allowedPrefixes = ["adhkar.", "reminder."]

    private init() {
        lastBackupDate = defaults.object(forKey: "backup.lastDate") as? Date
    }

    func createBackup(completion: @escaping (URL?, String?) -> Void) {
        guard let webView = QuranWebBridge.webView else {
            completion(nil, "المتصفح الداخلي مش جاهز لسه.")
            return
        }
        isBusy = true
        let js = "JSON.stringify(Object.fromEntries(Object.keys(localStorage).map(function(key) { return [key, localStorage.getItem(key)]; })))"
        webView.evaluateJavaScript(js) { result, _ in
            var web: [String: String] = [:]
            if let str = result as? String,
               let data = str.data(using: .utf8),
               let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] {
                for (key, value) in obj {
                    if let text = value as? String {
                        web[key] = text
                    }
                }
            }
            DispatchQueue.main.async {
                if let url = self.writeBackup(web: web) {
                    self.isBusy = false
                    completion(url, nil)
                } else {
                    self.isBusy = false
                    completion(nil, "تعذّر إنشاء ملف النسخة الاحتياطية.")
                }
            }
        }
    }

    private func writeBackup(web: [String: String]) -> URL? {
        var native: [String: Any] = [:]
        for (key, value) in defaults.dictionaryRepresentation() {
            guard allowedPrefixes.contains(where: { key.hasPrefix($0) }) else { continue }
            if value is String || value is NSNumber || value is Bool || value is [String] || value is [Any] || value is Data {
                native[key] = value
            }
        }
        let payload: [String: Any] = [
            "format": "quran-reader-backup",
            "version": 1,
            "exportedAt": ISO8601DateFormatter().string(from: Date()),
            "web": web,
            "native": native,
        ]
        guard JSONSerialization.isValidJSONObject(payload),
              let data = try? JSONSerialization.data(withJSONObject: payload, options: [.prettyPrinted]) else {
            return nil
        }
        let backups = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("Backups", isDirectory: true)
        try? FileManager.default.createDirectory(at: backups, withIntermediateDirectories: true)
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.dateFormat = "yyyyMMdd-HHmmss"
        let url = backups.appendingPathComponent("QuranBackup-\(formatter.string(from: Date())).json")
        do {
            try data.write(to: url, options: .atomic)
            let now = Date()
            defaults.set(now, forKey: "backup.lastDate")
            lastBackupDate = now
            pruneOldBackups(in: backups)
            return url
        } catch {
            return nil
        }
    }

    private func pruneOldBackups(in directory: URL) {
        let fm = FileManager.default
        let files = ((try? fm.contentsOfDirectory(at: directory, includingPropertiesForKeys: [.contentModificationDateKey], options: [.skipsHiddenFiles])) ?? [])
            .filter { $0.pathExtension.lowercased() == "json" }
            .sorted { a, b in
                let da = (try? a.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast
                let db = (try? b.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast
                return da > db
            }
        if files.count > 6 {
            for url in files.dropFirst(6) {
                try? fm.removeItem(at: url)
            }
        }
    }

    func restore(from url: URL, completion: @escaping (Bool, String) -> Void) {
        isBusy = true
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        guard let data = try? Data(contentsOf: url),
              let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              (obj["format"] as? String) == "quran-reader-backup" else {
            isBusy = false
            completion(false, "الملف المختار مش نسخة احتياطية صالحة من تطبيق القرآن الكريم.")
            return
        }
        let native = obj["native"] as? [String: Any] ?? [:]
        var restoredNative = 0
        for (key, value) in native where allowedPrefixes.contains(where: { key.hasPrefix($0) }) {
            defaults.set(value, forKey: key)
            restoredNative += 1
        }
        ReminderSettings.shared.reloadFromDefaults()
        AdhkarStore.shared.reloadFromDefaults()

        let web = obj["web"] as? [String: String] ?? [:]
        guard let webView = QuranWebBridge.webView else {
            isBusy = false
            completion(false, "المتصفح الداخلي مش جاهز.")
            return
        }
        webView.callAsyncJavaScript(
            "for (const [key, value] of Object.entries(entries)) { localStorage.setItem(key, String(value)); } return Object.keys(entries).length;",
            arguments: ["entries": web],
            in: nil,
            in: .page
        ) { result in
            DispatchQueue.main.async {
                self.isBusy = false
                switch result {
                case .success:
                    QuranNotifications.shared.rescheduleAll()
                    webView.reload()
                    completion(true, "تمت استعادة النسخة الاحتياطية بنجاح (\(restoredNative) إعداد و\(web.count) عنصر).")
                case .failure(let error):
                    completion(false, "تعذّرت استعادة بيانات التطبيق: \(error.localizedDescription)")
                }
            }
        }
    }
}

struct BackupDocumentPicker: UIViewControllerRepresentable {
    var onPick: (URL) -> Void
    var onCancel: () -> Void = {}

    func makeCoordinator() -> Coordinator {
        Coordinator(parent: self)
    }

    func makeUIViewController(context: Context) -> UIDocumentPickerViewController {
        let picker = UIDocumentPickerViewController(forOpeningContentTypes: [UTType.json, UTType.data], asCopy: true)
        picker.allowsMultipleSelection = false
        picker.shouldShowFileExtensions = true
        picker.delegate = context.coordinator
        return picker
    }

    func updateUIViewController(_ uiViewController: UIDocumentPickerViewController, context: Context) {}

    final class Coordinator: NSObject, UIDocumentPickerDelegate {
        private let parent: BackupDocumentPicker

        init(parent: BackupDocumentPicker) {
            self.parent = parent
        }

        func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
            if let url = urls.first {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) {
                    self.parent.onPick(url)
                }
            }
        }

        func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
            parent.onCancel()
        }
    }
}

struct BackupShareSheet: UIViewControllerRepresentable {
    let items: [Any]

    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: items, applicationActivities: nil)
    }

    func updateUIViewController(_ uiViewController: UIActivityViewController, context: Context) {}
}

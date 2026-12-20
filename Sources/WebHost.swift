import SwiftUI
import UIKit
import UniformTypeIdentifiers
import WebKit

/// Serves the bundled web UI and the verse audio to the web view under
/// app://quran/…, so the page has a real origin (fetch, workers, media).
final class AppSchemeHandler: NSObject, WKURLSchemeHandler {
    static let scheme = "app"
    static let origin = "app://quran/"
    private var active = Set<ObjectIdentifier>()
    private let webRoot = Bundle.main.url(forResource: "web", withExtension: nil)

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        active.insert(ObjectIdentifier(task))
        guard let url = task.request.url else { return fail(task, 400) }
        let parts = url.path.split(separator: "/").map(String.init)
        if parts.count == 3, parts[0] == "audio" {
            AudioStore.shared.fetch(parts[1], parts[2]) { [weak self] file, cached in
                DispatchQueue.main.async {
                    guard let self = self else { return }
                    guard let file = file else { return self.fail(task, 404) }
                    self.serve(task, file: file, extra: ["X-Offline": cached ? "1" : "0"])
                }
            }
            return
        }
        guard let root = webRoot else { return fail(task, 500) }
        let relative = parts.isEmpty ? "index.html" : parts.joined(separator: "/")
        let file = root.appendingPathComponent(relative).standardizedFileURL
        guard file.path.hasPrefix(root.standardizedFileURL.path), FileManager.default.fileExists(atPath: file.path) else {
            return fail(task, 404)
        }
        serve(task, file: file, extra: [:])
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {
        active.remove(ObjectIdentifier(task))
    }

    private func mime(_ file: URL) -> String {
        switch file.pathExtension.lowercased() {
        case "html": return "text/html; charset=utf-8"
        case "js": return "text/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json": return "application/json; charset=utf-8"
        case "svg": return "image/svg+xml"
        case "woff2": return "font/woff2"
        case "mp3": return "audio/mpeg"
        case "wav": return "audio/wav"
        case "png": return "image/png"
        default: return UTType(filenameExtension: file.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
        }
    }

    private func serve(_ task: WKURLSchemeTask, file: URL, extra: [String: String]) {
        guard active.contains(ObjectIdentifier(task)), let url = task.request.url else { return }
        guard let data = try? Data(contentsOf: file, options: .mappedIfSafe) else { return fail(task, 404) }
        var headers = extra
        headers["Content-Type"] = mime(file)
        headers["Access-Control-Allow-Origin"] = "*"
        headers["Access-Control-Expose-Headers"] = "X-Offline"
        headers["Accept-Ranges"] = "bytes"
        headers["Cache-Control"] = "no-cache"

        var body = data
        var status = 200
        // Media elements ask for byte ranges.
        if let range = task.request.value(forHTTPHeaderField: "Range"), range.hasPrefix("bytes="), !data.isEmpty {
            let spec = range.dropFirst(6).split(separator: "-", omittingEmptySubsequences: false)
            let total = data.count
            var start = spec.first.flatMap { Int($0) } ?? 0
            var end = spec.count > 1 ? (Int(spec[1]) ?? total - 1) : total - 1
            if spec.first?.isEmpty == true, spec.count > 1, let suffix = Int(spec[1]) {
                start = max(0, total - suffix)
                end = total - 1
            }
            end = min(end, total - 1)
            if start <= end {
                body = data.subdata(in: start..<(end + 1))
                status = 206
                headers["Content-Range"] = "bytes \(start)-\(end)/\(total)"
            }
        }
        headers["Content-Length"] = String(body.count)
        guard let response = HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: headers) else {
            return fail(task, 500)
        }
        task.didReceive(response)
        task.didReceive(body)
        task.didFinish()
        active.remove(ObjectIdentifier(task))
    }

    private func fail(_ task: WKURLSchemeTask, _ status: Int) {
        guard active.contains(ObjectIdentifier(task)) else { return }
        if let url = task.request.url,
           let response = HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: ["Content-Length": "0"]) {
            task.didReceive(response)
            task.didFinish()
        } else {
            task.didFailWithError(NSError(domain: "AppScheme", code: status))
        }
        active.remove(ObjectIdentifier(task))
    }
}

final class WebHostController: UIViewController, WKScriptMessageHandlerWithReply, WKNavigationDelegate, WKUIDelegate {
    private var webView: WKWebView!
    private let scheme = AppSchemeHandler()
    private let microphone = Microphone()
    private let speech = SpeechEngine()
    private let background = UIColor(red: 0.039, green: 0.059, blue: 0.075, alpha: 1)

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = background

        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(scheme, forURLScheme: AppSchemeHandler.scheme)
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "native")

        webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.isOpaque = false
        webView.backgroundColor = background
        webView.scrollView.backgroundColor = background
        webView.scrollView.bounces = false
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.allowsLinkPreview = false
        if #available(iOS 16.4, *) { webView.isInspectable = true }
        QuranWebBridge.webView = webView
        webView.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(webView)
        let guide = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            webView.topAnchor.constraint(equalTo: guide.topAnchor),
            webView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            webView.bottomAnchor.constraint(equalTo: view.bottomAnchor),
        ])

        let center = NotificationCenter.default
        center.addObserver(forName: UIApplication.protectedDataWillBecomeUnavailableNotification, object: nil, queue: .main) { [weak self] _ in
            self?.emit("system:lock", ["locked": true])
        }
        center.addObserver(forName: UIApplication.protectedDataDidBecomeAvailableNotification, object: nil, queue: .main) { [weak self] _ in
            self?.emit("system:lock", ["locked": false])
        }
        center.addObserver(forName: UIApplication.willResignActiveNotification, object: nil, queue: .main) { [weak self] _ in
            self?.handoffToNative()
        }
        center.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { [weak self] _ in
            self?.handoffToNative()
            BackgroundAudio.shared.ensureBackgroundPlayback()
        }
        center.addObserver(forName: UIApplication.willEnterForegroundNotification, object: nil, queue: .main) { [weak self] _ in
            self?.webView.evaluateJavaScript("window.quranNativeSync && window.quranNativeSync();", completionHandler: nil)
        }

        BackgroundAudio.shared.onEvent = { [weak self] name, payload in
            self?.emit(name, payload)
        }

        if let url = URL(string: AppSchemeHandler.origin + "index.html") {
            webView.load(URLRequest(url: url))
        }
        SelfTest.runIfRequested(webView: webView)
    }

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }

    // MARK: native → web

    private func handoffToNative() {
        webView.evaluateJavaScript(
            "window.quranNativeHandoff && window.quranNativeHandoff();",
            completionHandler: nil
        )
    }

    private func emit(_ name: String, _ payload: Any) {
        guard let data = try? JSONSerialization.data(withJSONObject: [payload]),
              let json = String(data: data, encoding: .utf8) else { return }
        webView.evaluateJavaScript("window.__native && window.__native.emit('\(name)', \(json)[0]);", completionHandler: nil)
    }

    // MARK: web → native

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
        guard let body = message.body as? [String: Any], let cmd = body["cmd"] as? String else {
            return replyHandler(nil, "Bad message")
        }
        let folder = body["folder"] as? String ?? ""
        let surah = (body["surah"] as? NSNumber)?.intValue ?? 0
        let count = (body["count"] as? NSNumber)?.intValue ?? 0

        switch cmd {
        case "log":
            NSLog("[web] %@", body["text"] as? String ?? "")
            replyHandler(true, nil)

        case "audioHas":
            let name = body["name"] as? String ?? ""
            replyHandler(["cached": AudioStore.valid(folder, name) && AudioStore.shared.has(folder, name)], nil)

        case "audioStatus":
            DispatchQueue.global(qos: .utility).async {
                let available = AudioStore.valid(folder, "000000.mp3") && AudioStore.shared.surahAvailable(folder, surah: surah, count: count)
                DispatchQueue.main.async { replyHandler(["available": available], nil) }
            }

        case "downloadSurah":
            guard AudioStore.valid(folder, "000000.mp3"), (1...114).contains(surah), count > 0 else {
                return replyHandler(nil, "Invalid download")
            }
            AudioStore.shared.downloadSurah(folder, surah: surah, count: count, progress: { [weak self] done in
                DispatchQueue.main.async {
                    self?.emit("download:progress", ["folder": folder, "surah": surah, "done": done, "total": count])
                }
            }, done: { [weak self] errors in
                let result: [String: Any] = ["folder": folder, "surah": surah, "done": count, "total": count, "errors": errors]
                self?.emit("download:done", result)
                replyHandler(result, nil)
            })

        case "bgPlay":
            guard AudioStore.valid(folder, "000000.mp3"),
                  (1...114).contains(surah), count > 0 else {
                return replyHandler(nil, "Invalid background audio")
            }
            let ayah = (body["ayah"] as? NSNumber)?.intValue ?? 1
            let time = (body["time"] as? NSNumber)?.doubleValue ?? 0
            let rate = (body["rate"] as? NSNumber)?.floatValue ?? 1
            let repeatExtra = (body["repeatExtra"] as? NSNumber)?.intValue ?? 0
            let rangeFrom = (body["rangeFrom"] as? NSNumber)?.intValue ?? 0
            let rangeTo = (body["rangeTo"] as? NSNumber)?.intValue ?? 0
            let rangeTimes = (body["rangeTimes"] as? NSNumber)?.intValue ?? 0
            let rangeLoop = (body["rangeLoop"] as? NSNumber)?.intValue ?? 0
            BackgroundAudio.shared.start(
                folder: folder,
                surah: surah,
                fromAyah: ayah,
                count: count,
                time: time,
                rate: rate,
                reciterName: body["reciter"] as? String ?? "",
                surahName: body["surahName"] as? String ?? "",
                repeatExtra: repeatExtra,
                rangeFrom: rangeFrom,
                rangeTo: rangeTo,
                rangeTimes: rangeTimes,
                rangeLoop: rangeLoop
            )
            replyHandler(true, nil)

        case "bgStop":
            replyHandler(BackgroundAudio.shared.stop(), nil)

        case "bgPause":
            BackgroundAudio.shared.pause()
            replyHandler(true, nil)

        case "bgResume":
            BackgroundAudio.shared.resume()
            replyHandler(true, nil)

        case "bgSeek":
            BackgroundAudio.shared.seek((body["time"] as? NSNumber)?.doubleValue ?? 0)
            replyHandler(true, nil)

        case "bgNext":
            BackgroundAudio.shared.next()
            replyHandler(true, nil)

        case "bgPrev":
            BackgroundAudio.shared.previous()
            replyHandler(true, nil)

        case "bgSetRate":
            BackgroundAudio.shared.setRate((body["rate"] as? NSNumber)?.floatValue ?? 1)
            replyHandler(true, nil)

        case "bgMute":
            let muted = (body["muted"] as? NSNumber)?.boolValue ?? (body["muted"] as? Bool) ?? false
            BackgroundAudio.shared.setMuted(muted)
            replyHandler(true, nil)

        case "bgState":
            replyHandler(BackgroundAudio.shared.state(), nil)

        case "bgSetSleep":
            BackgroundAudio.shared.setSleep(seconds: (body["seconds"] as? NSNumber)?.doubleValue ?? 0)
            replyHandler(true, nil)

        case "tafsir":
            TafsirStore.shared.get(surah) { ayahs, offline in
                if let ayahs = ayahs {
                    replyHandler(["ayahs": ayahs, "offline": offline], nil)
                } else {
                    replyHandler(nil, "Tafsir unavailable")
                }
            }

        case "copy":
            UIPasteboard.general.string = body["text"] as? String ?? ""
            replyHandler(true, nil)

        case "openAdhkar":
            DispatchQueue.main.async {
                NativeRouter.shared.showAdhkar = true
            }
            replyHandler(true, nil)

        case "openMore":
            DispatchQueue.main.async {
                NativeRouter.shared.showMore = true
            }
            replyHandler(true, nil)

        case "syncKhatma":
            let reminder = body["reminder"] as? String ?? ""
            if !reminder.isEmpty {
                ReminderSettings.shared.setWirdReminder(text: reminder)
            }
            replyHandler(true, nil)

        case "micStart":
            microphone.start(onBlock: { [weak self] data in
                self?.emit("mic", data.base64EncodedString())
            }, completion: { error in
                replyHandler(error == nil ? ["ok": true] : ["ok": false, "error": error ?? ""], nil)
            })

        case "micStop":
            microphone.stop()
            replyHandler(true, nil)

        case "asrStart":
            speech.start { error in
                if let error = error { replyHandler(nil, error) } else { replyHandler(true, nil) }
            }

        case "asrTranscribe":
            guard let text = body["audio"] as? String, let data = Data(base64Encoded: text) else {
                return replyHandler(nil, "Bad audio")
            }
            speech.transcribe(pcm16ToFloat(data)) { result, error in
                guard let result = result else { return replyHandler(nil, error ?? "ASR failed") }
                replyHandler(["text": result.text, "tokens": result.tokens, "avgLogprob": result.avgLogprob, "ms": result.ms], nil)
            }

        case "asrStop":
            replyHandler(true, nil)

        default:
            replyHandler(nil, "Unknown command \(cmd)")
        }
    }

    // MARK: web view delegates

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if let url = action.request.url, let scheme = url.scheme?.lowercased(), scheme == "http" || scheme == "https",
           action.targetFrame?.isMainFrame != false {
            UIApplication.shared.open(url)
            return decisionHandler(.cancel)
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url { UIApplication.shared.open(url) }
        return nil
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.reload()
    }

    @available(iOS 15.0, *)
    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        decisionHandler(origin.protocol == AppSchemeHandler.scheme ? .grant : .deny)
    }
}

struct WebHost: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> WebHostController { WebHostController() }
    func updateUIViewController(_ controller: WebHostController, context: Context) {}
}

/// `-selftest` launch argument (used by CI in the simulator): runs the speech
/// model on a bundled recording and dumps the page state, then writes both to
/// Documents/selftest.json.
enum SelfTest {
    static func runIfRequested(webView: WKWebView) {
        guard ProcessInfo.processInfo.arguments.contains("-selftest") else { return }
        var report: [String: Any] = [:]
        let out = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("selftest.json")
        func save() {
            if let data = try? JSONSerialization.data(withJSONObject: report, options: [.prettyPrinted]) {
                try? data.write(to: out, options: .atomic)
            }
        }

        DispatchQueue.global(qos: .userInitiated).async {
            var asr: [String: Any] = [:]
            do {
                guard let dir = SpeechEngine.modelDir, let wav = Bundle.main.url(forResource: "selftest", withExtension: "wav"),
                      let audio = readWav16(wav) else { throw NSError(domain: "SelfTest", code: 1, userInfo: [NSLocalizedDescriptionKey: "resources missing"]) }
                let loadStart = Date()
                let runner = try WhisperRunner(modelDir: dir)
                asr["loadMs"] = Int(Date().timeIntervalSince(loadStart) * 1000)
                let first = try runner.transcribe(audio)
                let second = try runner.transcribe(Array(audio.prefix(8 * 16000)))
                asr["text"] = first.text
                asr["ms"] = first.ms
                asr["text8s"] = second.text
                asr["ms8s"] = second.ms
            } catch {
                asr["error"] = String(describing: error)
            }
            DispatchQueue.main.async {
                report["asr"] = asr
                save()
            }
        }

        let script = """
        (async () => {
          const wait = (ms) => new Promise((r) => setTimeout(r, ms));
          const out = { href: location.href, secure: window.isSecureContext, media: Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia), mediaSession: 'mediaSession' in navigator };
          try {
            out.ayahs = document.querySelectorAll('.ayah').length;
            out.surahs = document.querySelectorAll('#surahList > *').length;
            out.title = (document.querySelector('.surah-head h1') || {}).textContent || '';
            out.search = (await window.quranAPI.searchQuran('الحمد لله')).total;
            out.audio = (await window.quranAPI.getAudioData({ folder: 'Husary_128kbps', surah: 1, ayah: 1 })).data.byteLength;
            document.getElementById('playBtn').click();
            await wait(6000);
            out.playing = document.getElementById('playBtn').getAttribute('aria-label');
            out.ctx = window.__gaplessPlayer ? 'gapless' : 'none';
            out.time = document.getElementById('curTime').textContent;
            document.getElementById('playBtn').click();
            out.tafsir = (await window.quranAPI.getTafsir(1)).ayahs.length;
          } catch (error) { out.error = String(error && error.stack || error); }
          return JSON.stringify(out);
        })()
        """
        DispatchQueue.main.asyncAfter(deadline: .now() + 6) {
            webView.callAsyncJavaScript("return await \(script)", arguments: [:], in: nil, in: .page) { result in
                switch result {
                case .success(let value): report["web"] = value
                case .failure(let error): report["web"] = "JS error: \(error)"
                }
                save()
            }
        }
    }
}

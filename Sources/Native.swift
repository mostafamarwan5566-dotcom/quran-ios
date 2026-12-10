import AVFoundation
import Foundation
import UIKit

/// Verse audio kept on the device: Documents/audio/<reciter>/<sss><aaa>.mp3,
/// filled from everyayah.com the first time a verse is played or downloaded.
final class AudioStore {
    static let shared = AudioStore()
    private let online = "https://everyayah.com/data"
    private let session: URLSession = {
        let config = URLSessionConfiguration.default
        config.timeoutIntervalForRequest = 60
        config.httpMaximumConnectionsPerHost = 6
        return URLSession(configuration: config)
    }()

    private var root: URL {
        FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("audio", isDirectory: true)
    }

    static func valid(_ folder: String, _ name: String) -> Bool {
        let folderOK = folder.range(of: "^[A-Za-z0-9_.-]+$", options: .regularExpression) != nil && !folder.contains("..")
        let nameOK = name.range(of: "^[0-9]{6}\\.mp3$", options: .regularExpression) != nil
        return folderOK && nameOK
    }

    func file(_ folder: String, _ name: String) -> URL {
        root.appendingPathComponent(folder, isDirectory: true).appendingPathComponent(name)
    }

    func has(_ folder: String, _ name: String) -> Bool {
        let attributes = try? FileManager.default.attributesOfItem(atPath: file(folder, name).path)
        return ((attributes?[.size] as? NSNumber)?.intValue ?? 0) > 2000
    }

    /// Local file for a verse, downloading it first when needed. `cached` tells
    /// whether it was already on the device.
    func fetch(_ folder: String, _ name: String, completion: @escaping (URL?, Bool) -> Void) {
        guard AudioStore.valid(folder, name) else { return completion(nil, false) }
        let target = file(folder, name)
        if has(folder, name) { return completion(target, true) }
        guard let url = URL(string: "\(online)/\(folder)/\(name)") else { return completion(nil, false) }
        var request = URLRequest(url: url)
        request.setValue("audio/mpeg", forHTTPHeaderField: "Accept")
        session.dataTask(with: request) { data, response, _ in
            guard let data = data, data.count > 2000, (response as? HTTPURLResponse)?.statusCode == 200 else {
                return completion(nil, false)
            }
            do {
                try FileManager.default.createDirectory(at: target.deletingLastPathComponent(), withIntermediateDirectories: true)
                try data.write(to: target, options: .atomic)
                completion(target, false)
            } catch {
                completion(nil, false)
            }
        }.resume()
    }

    func name(_ surah: Int, _ ayah: Int) -> String {
        String(format: "%03d%03d.mp3", surah, ayah)
    }

    func surahAvailable(_ folder: String, surah: Int, count: Int) -> Bool {
        guard count > 0 else { return false }
        for ayah in 1...count where !has(folder, name(surah, ayah)) { return false }
        return true
    }

    func downloadSurah(_ folder: String, surah: Int, count: Int, progress: @escaping (Int) -> Void, done: @escaping ([String]) -> Void) {
        guard count > 0 else { return done([]) }
        let lock = NSLock()
        var cursor = 0
        var finished = 0
        var errors: [String] = []
        let group = DispatchGroup()

        func next() {
            lock.lock()
            guard cursor < count else {
                lock.unlock()
                group.leave()
                return
            }
            cursor += 1
            let file = name(surah, cursor)
            lock.unlock()
            fetch(folder, file) { url, _ in
                lock.lock()
                if url == nil { errors.append(file) }
                finished += 1
                let value = finished
                lock.unlock()
                progress(value)
                next()
            }
        }

        for _ in 0..<min(5, count) {
            group.enter()
            next()
        }
        group.notify(queue: .main) { done(errors) }
    }
}

/// Tafsir al-Muyassar, fetched once per surah and then read from disk.
final class TafsirStore {
    static let shared = TafsirStore()
    private var memory: [Int: [String]] = [:]

    private func file(_ surah: Int) -> URL {
        FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("tafsir/muyassar", isDirectory: true)
            .appendingPathComponent(String(format: "%03d.json", surah))
    }

    func get(_ surah: Int, completion: @escaping ([String]?, Bool) -> Void) {
        guard (1...114).contains(surah) else { return completion(nil, false) }
        if let ayahs = memory[surah] { return completion(ayahs, true) }
        let target = file(surah)
        if let data = try? Data(contentsOf: target),
           let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
           let ayahs = json["ayahs"] as? [String], !ayahs.isEmpty {
            memory[surah] = ayahs
            return completion(ayahs, true)
        }
        guard let url = URL(string: "https://api.alquran.cloud/v1/surah/\(surah)/ar.muyassar") else { return completion(nil, false) }
        var request = URLRequest(url: url)
        request.timeoutInterval = 30
        URLSession.shared.dataTask(with: request) { [weak self] data, _, _ in
            var ayahs: [String] = []
            if let data = data,
               let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
               let payload = json["data"] as? [String: Any],
               let list = payload["ayahs"] as? [[String: Any]] {
                ayahs = list.map { (($0["text"] as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines) }
            }
            DispatchQueue.main.async {
                guard !ayahs.isEmpty else { return completion(nil, false) }
                self?.memory[surah] = ayahs
                try? FileManager.default.createDirectory(at: target.deletingLastPathComponent(), withIntermediateDirectories: true)
                if let out = try? JSONSerialization.data(withJSONObject: ["edition": "ar.muyassar", "ayahs": ayahs]) {
                    try? out.write(to: target, options: .atomic)
                }
                completion(ayahs, false)
            }
        }.resume()
    }
}

/// The app's audio session: playback that keeps going with the screen locked,
/// switching to play-and-record while the microphone is in use.
enum Session {
    static func playback() {
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.playback, mode: .default, options: [])
        try? session.setActive(true)
    }

    static func record() throws {
        let session = AVAudioSession.sharedInstance()
        try session.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker, .allowBluetooth])
        try session.setActive(true)
    }
}

/// Microphone capture for the recitation mode when the web view can't provide
/// one: 16 kHz mono, delivered in 100 ms blocks of 16-bit PCM.
final class Microphone {
    private let engine = AVAudioEngine()
    private var converter: AVAudioConverter?
    private var pending: [Float] = []
    private var running = false
    private var onBlock: ((Data) -> Void)?
    private let block = 1600

    init() {
        NotificationCenter.default.addObserver(forName: .AVAudioEngineConfigurationChange, object: engine, queue: .main) { [weak self] _ in
            // Another audio client changed the route or category: take the mic back.
            guard let self = self, self.running, let callback = self.onBlock else { return }
            self.teardown()
            try? self.begin(callback)
        }
    }

    func start(onBlock: @escaping (Data) -> Void, completion: @escaping (String?) -> Void) {
        AVAudioSession.sharedInstance().requestRecordPermission { granted in
            DispatchQueue.main.async {
                guard granted else { return completion("denied") }
                do {
                    try self.begin(onBlock)
                    completion(nil)
                } catch {
                    completion("unavailable")
                }
            }
        }
    }

    private func begin(_ callback: @escaping (Data) -> Void) throws {
        try Session.record()
        let input = engine.inputNode
        let format = input.outputFormat(forBus: 0)
        guard format.sampleRate > 0, format.channelCount > 0,
              let target = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: 16000, channels: 1, interleaved: false),
              let converter = AVAudioConverter(from: format, to: target) else {
            throw NSError(domain: "Microphone", code: 1)
        }
        self.converter = converter
        onBlock = callback
        pending.removeAll()
        input.installTap(onBus: 0, bufferSize: 4096, format: format) { [weak self] buffer, _ in
            self?.consume(buffer, format: format, target: target)
        }
        engine.prepare()
        try engine.start()
        running = true
        UIApplication.shared.isIdleTimerDisabled = true
    }

    private func consume(_ buffer: AVAudioPCMBuffer, format: AVAudioFormat, target: AVAudioFormat) {
        guard let converter = converter else { return }
        let capacity = AVAudioFrameCount(Double(buffer.frameLength) * 16000 / format.sampleRate) + 64
        guard let out = AVAudioPCMBuffer(pcmFormat: target, frameCapacity: capacity) else { return }
        var fed = false
        var error: NSError?
        converter.convert(to: out, error: &error) { _, status in
            if fed {
                status.pointee = .noDataNow
                return nil
            }
            fed = true
            status.pointee = .haveData
            return buffer
        }
        guard error == nil, let channel = out.floatChannelData?[0], out.frameLength > 0 else { return }
        pending.append(contentsOf: UnsafeBufferPointer(start: channel, count: Int(out.frameLength)))
        while pending.count >= block {
            var pcm = [Int16](repeating: 0, count: block)
            for i in 0..<block { pcm[i] = Int16(max(-32768, min(32767, (pending[i] * 32767).rounded()))) }
            pending.removeFirst(block)
            let data = pcm.withUnsafeBufferPointer { Data(buffer: $0) }
            DispatchQueue.main.async { [weak self] in
                guard let self = self, self.running else { return }
                self.onBlock?(data)
            }
        }
    }

    private func teardown() {
        engine.inputNode.removeTap(onBus: 0)
        engine.stop()
        converter = nil
    }

    func stop() {
        guard running else { return }
        running = false
        onBlock = nil
        teardown()
        UIApplication.shared.isIdleTimerDisabled = false
        Session.playback()
    }
}

/// Owns the speech model on a background queue; it is released again after a
/// few idle minutes to give the memory back.
final class SpeechEngine {
    private let queue = DispatchQueue(label: "quran.asr", qos: .userInitiated)
    private var runner: WhisperRunner?
    private var idle: DispatchWorkItem?

    static var modelDir: URL? { Bundle.main.url(forResource: "asr-model", withExtension: nil) }

    private func touch() {
        idle?.cancel()
        let item = DispatchWorkItem { [weak self] in self?.queue.async { self?.runner = nil } }
        idle = item
        DispatchQueue.main.asyncAfter(deadline: .now() + 180, execute: item)
    }

    func start(completion: @escaping (String?) -> Void) {
        touch()
        queue.async {
            do {
                if self.runner == nil {
                    guard let dir = SpeechEngine.modelDir else { throw NSError(domain: "ASR", code: 1, userInfo: [NSLocalizedDescriptionKey: "Model missing"]) }
                    let threads = Int32(max(2, min(4, ProcessInfo.processInfo.activeProcessorCount - 2)))
                    let runner = try WhisperRunner(modelDir: dir, threads: threads)
                    // First run pays for graph warm-up; do it before the user starts reciting.
                    _ = try runner.transcribe([Float](repeating: 0, count: 16000), maxTokens: 4)
                    self.runner = runner
                }
                DispatchQueue.main.async { completion(nil) }
            } catch {
                DispatchQueue.main.async { completion(error.localizedDescription) }
            }
        }
    }

    func transcribe(_ audio: [Float], completion: @escaping (WhisperRunner.Result?, String?) -> Void) {
        touch()
        queue.async {
            guard let runner = self.runner else {
                return DispatchQueue.main.async { completion(nil, "Model not loaded") }
            }
            do {
                let result = try runner.transcribe(audio)
                DispatchQueue.main.async { completion(result, nil) }
            } catch {
                DispatchQueue.main.async { completion(nil, error.localizedDescription) }
            }
        }
    }
}

func pcm16ToFloat(_ data: Data) -> [Float] {
    let count = data.count / 2
    var out = [Float](repeating: 0, count: count)
    data.withUnsafeBytes { raw in
        let samples = raw.bindMemory(to: Int16.self)
        for i in 0..<count { out[i] = Float(samples[i]) / 32768 }
    }
    return out
}

func readWav16(_ url: URL) -> [Float]? {
    guard let data = try? Data(contentsOf: url), data.count > 44 else { return nil }
    return pcm16ToFloat(data.subdata(in: 44..<data.count))
}

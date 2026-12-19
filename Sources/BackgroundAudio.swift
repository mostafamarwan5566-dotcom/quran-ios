import AVFoundation
import MediaPlayer
import UIKit

/// Native player used while the app is in the background (and after it has
/// been backgrounded once). The web player cannot keep playing there because
/// WebKit suspends WebAudio, so playback is handed over to this queue player.
final class BackgroundAudio {
    static let shared = BackgroundAudio()

    /// Progress events (`bg:progress`) are forwarded to the web view.
    var onEvent: ((String, [String: Any]) -> Void)?

    private let player = AVQueuePlayer()
    private var allItems: [AVPlayerItem] = []
    private var itemAyahs: [Int] = []
    private var folder = ""
    private var surah = 0
    private var ayahCount = 0
    private var surahName = ""
    private var reciterName = ""
    private var rate: Float = 1
    private var wantPlay = false
    private var ticker: Any?
    private var currentObserver: NSKeyValueObservation?

    private init() {
        let commands = MPRemoteCommandCenter.shared()

        commands.playCommand.addTarget { [weak self] _ in
            guard let self = self, self.player.currentItem != nil else { return .commandFailed }
            self.resume()
            return .success
        }
        commands.pauseCommand.addTarget { [weak self] _ in
            guard let self = self else { return .commandFailed }
            self.pause()
            return .success
        }
        commands.togglePlayPauseCommand.addTarget { [weak self] _ in
            guard let self = self, self.player.currentItem != nil else { return .commandFailed }
            if self.wantPlay {
                self.pause()
            } else {
                self.resume()
            }
            return .success
        }
        commands.nextTrackCommand.addTarget { [weak self] _ in
            guard let self = self, self.player.currentItem != nil else { return .commandFailed }
            self.next()
            return .success
        }
        commands.previousTrackCommand.addTarget { [weak self] _ in
            guard let self = self, self.player.currentItem != nil else { return .commandFailed }
            self.previous()
            return .success
        }

        ticker = player.addPeriodicTimeObserver(
            forInterval: CMTime(seconds: 0.5, preferredTimescale: 600),
            queue: .main
        ) { [weak self] _ in
            self?.publishProgress()
        }

        currentObserver = player.observe(\.currentItem, options: [.new]) { [weak self] player, _ in
            guard let self = self else { return }
            if player.currentItem == nil, !self.allItems.isEmpty {
                self.wantPlay = false
                self.onEvent?("bg:progress", [
                    "active": false,
                    "ayah": self.itemAyahs.last ?? 0,
                    "time": 0,
                    "duration": 0,
                    "playing": false,
                ])
                self.allItems = []
                self.itemAyahs = []
                MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
            } else {
                self.publishProgress()
            }
        }

        NotificationCenter.default.addObserver(
            forName: UIApplication.didEnterBackgroundNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            self?.ensurePlaying()
        }

        NotificationCenter.default.addObserver(
            forName: UIApplication.willEnterForegroundNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            self?.ensurePlaying()
        }

        NotificationCenter.default.addObserver(
            forName: AVAudioSession.interruptionNotification,
            object: AVAudioSession.sharedInstance(),
            queue: .main
        ) { [weak self] note in
            guard let self = self,
                  let value = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
                  let type = AVAudioSession.InterruptionType(rawValue: value) else { return }
            if type == .began {
                self.player.pause()
                self.publishProgress()
            } else if let options = note.userInfo?[AVAudioSessionInterruptionOptionKey] as? UInt,
                      AVAudioSession.InterruptionOptions(rawValue: options).contains(.shouldResume) {
                self.wantPlay = true
                self.ensurePlaying()
            }
        }
    }

    var isActive: Bool {
        player.currentItem != nil
    }

    /// Called by the host when the app leaves the foreground, so a player that
    /// was paused by the system audio-session transition is started again.
    func ensureBackgroundPlayback() {
        ensurePlaying()
    }

    func start(folder: String,
               surah: Int,
               fromAyah: Int,
               count: Int,
               time: Double,
               rate: Float,
               reciterName: String,
               surahName: String) {
        reset()
        guard AudioStore.valid(folder, "000000.mp3"),
              (1...114).contains(surah),
              fromAyah >= 1, count >= fromAyah else { return }

        self.folder = folder
        self.surah = surah
        self.ayahCount = count
        self.surahName = surahName
        self.reciterName = reciterName
        self.rate = rate > 0 ? rate : 1

        var items: [AVPlayerItem] = []
        var ayahs: [Int] = []
        for ayah in fromAyah...count {
            let name = AudioStore.shared.name(surah, ayah)
            let url: URL
            if AudioStore.shared.has(folder, name) {
                url = AudioStore.shared.file(folder, name)
            } else if let remote = URL(string: "https://everyayah.com/data/\(folder)/\(name)") {
                url = remote
            } else {
                continue
            }
            items.append(AVPlayerItem(url: url))
            ayahs.append(ayah)
        }
        guard !items.isEmpty else { return }

        allItems = items
        itemAyahs = ayahs
        for item in items {
            player.insert(item, after: nil)
        }

        if time > 0.3, let first = items.first {
            first.seek(
                to: CMTime(seconds: max(0, time - 0.25), preferredTimescale: 600),
                toleranceBefore: .zero,
                toleranceAfter: .zero
            )
        }

        wantPlay = true
        activateSession()
        player.play()
        player.rate = self.rate
        updateNowPlaying()
        UIApplication.shared.beginReceivingRemoteControlEvents()
        publishProgress()
        scheduleRetries()
    }

    func pause() {
        wantPlay = false
        player.pause()
        updateNowPlaying()
        publishProgress()
    }

    func resume() {
        guard player.currentItem != nil else { return }
        wantPlay = true
        activateSession()
        player.play()
        player.rate = rate
        updateNowPlaying()
        publishProgress()
        scheduleRetries()
    }

    func seek(_ time: Double) {
        guard let item = player.currentItem else { return }
        let target = CMTime(seconds: max(0, time), preferredTimescale: 600)
        item.seek(to: target, toleranceBefore: .zero, toleranceAfter: .zero)
        publishProgress()
    }

    func next() {
        guard player.currentItem != nil else { return }
        player.advanceToNextItem()
        updateNowPlaying()
        publishProgress()
    }

    func previous() {
        guard player.currentItem != nil, surah > 0 else { return }
        let target = max(1, currentAyahNumber() - 1)
        start(
            folder: folder,
            surah: surah,
            fromAyah: target,
            count: ayahCount,
            time: 0,
            rate: rate,
            reciterName: reciterName,
            surahName: surahName
        )
    }

    func setRate(_ value: Float) {
        rate = value > 0 ? value : 1
        if wantPlay {
            player.rate = rate
        }
        updateNowPlaying()
    }

    func setMuted(_ muted: Bool) {
        player.isMuted = muted
    }

    func state() -> [String: Any] {
        guard let current = player.currentItem else {
            return ["active": false, "ayah": 0, "time": 0, "duration": 0, "playing": false]
        }
        let time = current.currentTime().seconds
        var duration = current.duration.seconds
        if !duration.isFinite || duration <= 0 { duration = 0 }
        return [
            "active": true,
            "ayah": currentAyahNumber(),
            "time": time.isFinite ? max(0, time) : 0,
            "duration": duration,
            "playing": wantPlay && player.rate > 0,
        ]
    }

    func stop() -> [String: Any] {
        let info = state()
        reset()
        return info
    }

    // MARK: private

    private func reset() {
        wantPlay = false
        player.pause()
        player.removeAllItems()
        allItems = []
        itemAyahs = []
        UIApplication.shared.endReceivingRemoteControlEvents()
        MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
        MPNowPlayingInfoCenter.default().playbackState = .paused
    }

    private func activateSession() {
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.playback, mode: .default, options: [])
        try? session.setActive(true)
    }

    private func currentAyahNumber() -> Int {
        guard let current = player.currentItem,
              let index = allItems.firstIndex(where: { $0 === current }),
              index < itemAyahs.count else {
            return itemAyahs.first ?? 0
        }
        return itemAyahs[index]
    }

    /// The system can pause the player while the app transitions to the
    /// background (for example when WebKit tears down its audio session), so
    /// retry playback for a couple of seconds unless the user paused.
    private func scheduleRetries() {
        for delay in [0.05, 0.3, 0.9, 1.8] {
            DispatchQueue.main.asyncAfter(deadline: .now() + delay) { [weak self] in
                guard let self = self, self.wantPlay, self.player.currentItem != nil else { return }
                if self.player.rate == 0 {
                    self.activateSession()
                    self.player.playImmediately(atRate: self.rate)
                }
                self.publishProgress()
            }
        }
    }

    private func ensurePlaying() {
        guard wantPlay, player.currentItem != nil else { return }
        activateSession()
        if player.rate == 0 {
            player.playImmediately(atRate: rate)
        }
        publishProgress()
    }

    private func publishProgress() {
        guard player.currentItem != nil else { return }
        onEvent?("bg:progress", state())
    }

    private func updateNowPlaying() {
        guard !allItems.isEmpty else { return }
        let ayah = currentAyahNumber()
        let current = player.currentItem
        let elapsed = current?.currentTime().seconds ?? 0
        var duration = current?.duration.seconds ?? 0
        if !duration.isFinite || duration <= 0 { duration = 0 }

        var info: [String: Any] = [
            MPMediaItemPropertyTitle: surahName.isEmpty ? "القرآن الكريم" : "\(surahName) • الآية \(ayah)",
            MPMediaItemPropertyArtist: reciterName,
            MPMediaItemPropertyAlbumTitle: "القرآن الكريم",
            MPNowPlayingInfoPropertyElapsedPlaybackTime: elapsed.isFinite ? max(0, elapsed) : 0,
            MPNowPlayingInfoPropertyPlaybackRate: player.rate,
        ]
        if duration > 0 {
            info[MPMediaItemPropertyPlaybackDuration] = duration
        }
        MPNowPlayingInfoCenter.default().nowPlayingInfo = info
        MPNowPlayingInfoCenter.default().playbackState = player.rate > 0 ? .playing : .paused
    }
}

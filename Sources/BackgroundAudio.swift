import AVFoundation
import MediaPlayer
import UIKit

/// Native iOS audio player. Playback on iOS runs entirely here so it keeps
/// going seamlessly when the app is backgrounded or the screen is locked.
final class BackgroundAudio {
    static let shared = BackgroundAudio()

    /// Progress events (`bg:progress`) are forwarded to the web view.
    var onEvent: ((String, [String: Any]) -> Void)?

    private let player = AVQueuePlayer()
    private var folder = ""
    private var surah = 0
    private var ayahCount = 0
    private var surahName = ""
    private var reciterName = ""
    private var rate: Float = 1
    private var wantPlay = false
    private var repeatExtra = 0
    private var rangeFrom = 0
    private var rangeTo = 0
    private var rangeTimes = 0
    private var rangeLoopUsed = 0
    private var lastPlannedAyah = 0
    private var repeatDoneForAyah = 0
    private var ayahByItem: [ObjectIdentifier: Int] = [:]
    private var loopByItem: [ObjectIdentifier: Int] = [:]
    private var ticker: Any?
    private var currentObserver: NSKeyValueObservation?
    private var sleepWork: DispatchWorkItem?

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
            guard let self = self, self.player.currentItem != nil else { return }
            self.refillQueue()
            self.updateNowPlaying()
            self.publishProgress()
        }

        currentObserver = player.observe(\.currentItem, options: [.new]) { [weak self] player, _ in
            DispatchQueue.main.async {
                guard let self = self else { return }
                if player.currentItem == nil {
                    if self.wantPlay && !self.lastPlannedAyahIsPending() {
                        self.finishPlayback()
                    }
                } else {
                    self.refillQueue()
                    self.updateNowPlaying()
                    self.publishProgress()
                }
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
               surahName: String,
               repeatExtra: Int = 0,
               rangeFrom: Int = 0,
               rangeTo: Int = 0,
               rangeTimes: Int = 0,
               rangeLoop: Int = 0) {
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
        self.repeatExtra = repeatExtra
        self.rangeFrom = rangeFrom
        self.rangeTo = rangeTo
        self.rangeTimes = rangeTimes
        self.rangeLoopUsed = max(0, rangeLoop)
        self.lastPlannedAyah = 0
        self.repeatDoneForAyah = 0

        guard let firstItem = makeItem(ayah: fromAyah, loopIndex: self.rangeLoopUsed) else { return }
        ayahByItem[ObjectIdentifier(firstItem)] = fromAyah
        loopByItem[ObjectIdentifier(firstItem)] = self.rangeLoopUsed
        lastPlannedAyah = fromAyah
        player.insert(firstItem, after: nil)
        refillQueue()

        if time > 0.3 {
            firstItem.seek(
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
        guard player.currentItem != nil, surah > 0 else { return }
        let target = min(ayahCount, currentAyahNumber() + 1)
        restart(fromAyah: target, time: 0)
    }

    func previous() {
        guard player.currentItem != nil, surah > 0 else { return }
        let target = max(1, currentAyahNumber() - 1)
        restart(fromAyah: target, time: 0)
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

    func setSleep(seconds: Double) {
        sleepWork?.cancel()
        sleepWork = nil
        guard seconds > 0 else { return }
        let work = DispatchWorkItem { [weak self] in
            guard let self = self, self.wantPlay else { return }
            self.pause()
        }
        sleepWork = work
        DispatchQueue.main.asyncAfter(deadline: .now() + seconds, execute: work)
    }

    func state() -> [String: Any] {
        guard let current = player.currentItem else {
            return [
                "active": false,
                "ayah": lastPlannedAyah,
                "time": 0,
                "duration": 0,
                "playing": false,
                "rangeLoop": rangeLoopUsed,
            ]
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
            "rangeLoop": currentLoopIndex() ?? rangeLoopUsed,
        ]
    }

    func stop() -> [String: Any] {
        let info = state()
        reset()
        return info
    }

    // MARK: private

    private func restart(fromAyah: Int, time: Double) {
        let savedLoop = rangeLoopUsed
        start(
            folder: folder,
            surah: surah,
            fromAyah: fromAyah,
            count: ayahCount,
            time: time,
            rate: rate,
            reciterName: reciterName,
            surahName: surahName,
            repeatExtra: repeatExtra,
            rangeFrom: rangeFrom,
            rangeTo: rangeTo,
            rangeTimes: rangeTimes,
            rangeLoop: rangeLoopUsed
        )
        _ = savedLoop
    }

    private func reset() {
        wantPlay = false
        sleepWork?.cancel()
        sleepWork = nil
        player.pause()
        player.removeAllItems()
        ayahByItem.removeAll()
        loopByItem.removeAll()
        lastPlannedAyah = 0
        repeatDoneForAyah = 0
        rangeLoopUsed = 0
        repeatExtra = 0
        rangeFrom = 0
        rangeTo = 0
        rangeTimes = 0
        UIApplication.shared.endReceivingRemoteControlEvents()
        MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
        MPNowPlayingInfoCenter.default().playbackState = .paused
    }

    private func finishPlayback() {
        wantPlay = false
        let payload: [String: Any] = [
            "active": false,
            "ayah": lastPlannedAyah,
            "time": 0,
            "duration": 0,
            "playing": false,
            "rangeLoop": rangeLoopUsed,
        ]
        MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
        MPNowPlayingInfoCenter.default().playbackState = .paused
        onEvent?("bg:progress", payload)
    }

    private func lastPlannedAyahIsPending() -> Bool {
        return false
    }

    private func makeItem(ayah: Int, loopIndex: Int) -> AVPlayerItem? {
        let name = AudioStore.shared.name(surah, ayah)
        let url: URL
        if AudioStore.shared.has(folder, name) {
            url = AudioStore.shared.file(folder, name)
        } else if let remote = URL(string: "https://everyayah.com/data/\(folder)/\(name)") {
            url = remote
        } else {
            return nil
        }
        let item = AVPlayerItem(url: url)
        loopByItem[ObjectIdentifier(item)] = loopIndex
        return item
    }

    private func refillQueue() {
        guard !folder.isEmpty, ayahCount > 0 else { return }
        var guardCount = 0
        while player.items().count < 3 && guardCount < 4 {
            guardCount += 1
            guard let next = nextPlannedAyah() else { break }
            guard let item = makeItem(ayah: next, loopIndex: rangeLoopUsed) else { break }
            ayahByItem[ObjectIdentifier(item)] = next
            lastPlannedAyah = next
            player.insert(item, after: nil)
        }
    }

    private func nextPlannedAyah() -> Int? {
        guard lastPlannedAyah > 0 else { return nil }
        if repeatExtra == -1 {
            return lastPlannedAyah
        }
        if repeatExtra > 0 && repeatDoneForAyah < repeatExtra {
            repeatDoneForAyah += 1
            return lastPlannedAyah
        }
        repeatDoneForAyah = 0
        if rangeFrom > 0, rangeTo >= rangeFrom, lastPlannedAyah == rangeTo {
            if rangeTimes == -1 || rangeLoopUsed + 1 < rangeTimes {
                rangeLoopUsed += 1
                return rangeFrom
            }
            return nil
        }
        if lastPlannedAyah < ayahCount {
            return lastPlannedAyah + 1
        }
        return nil
    }

    private func currentAyahNumber() -> Int {
        guard let current = player.currentItem else { return lastPlannedAyah }
        return ayahByItem[ObjectIdentifier(current)] ?? lastPlannedAyah
    }

    private func currentLoopIndex() -> Int? {
        guard let current = player.currentItem else { return nil }
        return loopByItem[ObjectIdentifier(current)]
    }

    private func activateSession() {
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.playback, mode: .default, options: [])
        try? session.setActive(true)
    }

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
        guard let current = player.currentItem else { return }
        let ayah = currentAyahNumber()
        let elapsed = current.currentTime().seconds
        var duration = current.duration.seconds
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

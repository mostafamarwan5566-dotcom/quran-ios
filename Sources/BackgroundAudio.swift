import AVFoundation
import MediaPlayer
import UIKit

/// Plays the rest of a surah natively while the app is in the background.
/// The web player hands over the current ayah + position before the web view
/// is suspended, and takes over again when the app returns to the foreground.
final class BackgroundAudio {
    static let shared = BackgroundAudio()

    private let player = AVQueuePlayer()
    private var allItems: [AVPlayerItem] = []
    private var itemAyahs: [Int] = []
    private var surahName = ""
    private var reciterName = ""
    private var rate: Float = 1
    private var ticker: Any?

    private init() {
        let commands = MPRemoteCommandCenter.shared()

        commands.playCommand.addTarget { [weak self] _ in
            guard let self = self, self.player.currentItem != nil else { return .commandFailed }
            self.play()
            return .success
        }
        commands.pauseCommand.addTarget { [weak self] _ in
            guard let self = self else { return .commandFailed }
            self.player.pause()
            self.updateNowPlaying()
            return .success
        }
        commands.togglePlayPauseCommand.addTarget { [weak self] _ in
            guard let self = self, self.player.currentItem != nil else { return .commandFailed }
            if self.player.rate > 0 {
                self.player.pause()
                self.updateNowPlaying()
            } else {
                self.play()
            }
            return .success
        }
        commands.nextTrackCommand.addTarget { [weak self] _ in
            guard let self = self, self.player.currentItem != nil else { return .commandFailed }
            self.player.advanceToNextItem()
            self.updateNowPlaying()
            return .success
        }

        ticker = player.addPeriodicTimeObserver(
            forInterval: CMTime(seconds: 1, preferredTimescale: 600),
            queue: .main
        ) { [weak self] _ in
            self?.updateNowPlaying()
        }
    }

    var isActive: Bool {
        player.currentItem != nil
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
        player.removeAllItems()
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

        activateSession()
        player.play()
        player.rate = self.rate
        updateNowPlaying()
        UIApplication.shared.beginReceivingRemoteControlEvents()
    }

    func stop() -> [String: Any] {
        let current = player.currentItem
        var ayah = itemAyahs.first ?? 0
        if let current = current,
           let index = allItems.firstIndex(where: { $0 === current }),
           index < itemAyahs.count {
            ayah = itemAyahs[index]
        }
        var time: Double = 0
        if let current = current {
            let value = current.currentTime().seconds
            if value.isFinite, value > 0 { time = value }
        }
        let wasPlaying = player.rate > 0 && current != nil
        reset()
        return ["ayah": ayah, "time": time, "playing": wasPlaying]
    }

    private func play() {
        player.play()
        player.rate = rate
        updateNowPlaying()
    }

    private func reset() {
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

    private func updateNowPlaying() {
        guard !allItems.isEmpty else { return }
        let current = player.currentItem
        var index = 0
        if let current = current,
           let found = allItems.firstIndex(where: { $0 === current }) {
            index = found
        }
        let ayah = index < itemAyahs.count ? itemAyahs[index] : (itemAyahs.last ?? 0)
        let elapsed = current?.currentTime().seconds ?? 0
        var duration = current?.duration.seconds ?? 0
        if !duration.isFinite || duration <= 0 {
            duration = 0
        }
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

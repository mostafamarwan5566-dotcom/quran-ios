import Foundation
import onnxruntime_objc

/// Whisper inference for the recitation (تسميع) feature: log-mel features,
/// ONNX encoder + merged decoder (greedy, KV cache) and byte-level token
/// decoding. A port of electron/asr/whisper.js from the Windows app.
final class WhisperRunner {
    struct Result {
        let text: String
        let tokens: Int
        let avgLogprob: Double
        let ms: Int
    }

    static let sampleRate = 16000
    private static let nFFT = 400
    private static let hop = 160
    private static let nMels = 80
    private static let nSamples = 30 * sampleRate
    private static let nFrames = 3000
    private static let nBins = nFFT / 2 + 1

    private static let eot = 50257
    private static let prompt: [Int64] = [50258, 50272, 50359, 50363] // sot, ar, transcribe, no-timestamps

    private let env: ORTEnv
    private let encoder: ORTSession
    private let decoder: ORTSession
    private let tokens: [String]
    private let suppress: Set<Int>
    private let beginSuppress: Set<Int>
    private let layers: Int
    private let byteOf: [UInt32: UInt8]
    private let window: [Double]
    private let filters: [[Double]]
    private let fft = MixedRadixFFT(size: WhisperRunner.nFFT)

    init(modelDir: URL, threads: Int32 = 4) throws {
        env = try ORTEnv(loggingLevel: .warning)
        let options = try ORTSessionOptions()
        try options.setIntraOpNumThreads(threads)
        try options.setGraphOptimizationLevel(.all)
        encoder = try ORTSession(env: env, modelPath: modelDir.appendingPathComponent("encoder.onnx").path, sessionOptions: options)
        decoder = try ORTSession(env: env, modelPath: modelDir.appendingPathComponent("decoder.onnx").path, sessionOptions: options)

        let data = try Data(contentsOf: modelDir.appendingPathComponent("tokens.json"))
        guard let json = try JSONSerialization.jsonObject(with: data) as? [String: Any],
              let list = json["tokens"] as? [String] else {
            throw NSError(domain: "Whisper", code: 1, userInfo: [NSLocalizedDescriptionKey: "Bad tokens.json"])
        }
        tokens = list
        suppress = Set((json["suppress"] as? [Int]) ?? [])
        beginSuppress = Set((json["beginSuppress"] as? [Int]) ?? [])
        layers = try decoder.inputNames().filter { $0.hasSuffix(".decoder.key") }.count

        // GPT-2 byte-level alphabet: printable bytes map to themselves, the rest to U+0100…
        var bytes: [Int] = Array(33...126) + Array(161...172) + Array(174...255)
        var chars = bytes
        var extra = 0
        for b in 0..<256 where !bytes.contains(b) {
            bytes.append(b)
            chars.append(256 + extra)
            extra += 1
        }
        var map: [UInt32: UInt8] = [:]
        for (index, code) in chars.enumerated() { map[UInt32(code)] = UInt8(bytes[index]) }
        byteOf = map

        window = (0..<WhisperRunner.nFFT).map { 0.5 - 0.5 * cos(2 * Double.pi * Double($0) / Double(WhisperRunner.nFFT)) }
        filters = WhisperRunner.melFilters()
    }

    // MARK: features

    private static func melFilters() -> [[Double]] {
        func hzToMel(_ hz: Double) -> Double { hz < 1000 ? 3 * hz / 200 : 15 + 27 * log(hz / 1000) / log(6.4) }
        func melToHz(_ mel: Double) -> Double { mel < 15 ? 200 * mel / 3 : 1000 * exp(log(6.4) * (mel - 15) / 27) }
        let melMin = hzToMel(0)
        let melMax = hzToMel(Double(sampleRate) / 2)
        let points = (0..<(nMels + 2)).map { melToHz(melMin + (melMax - melMin) * Double($0) / Double(nMels + 1)) }
        var result = [[Double]](repeating: [Double](repeating: 0, count: nBins), count: nMels)
        for m in 0..<nMels {
            let lower = points[m], center = points[m + 1], upper = points[m + 2]
            let norm = 2 / (upper - lower)
            for k in 0..<nBins {
                let freq = Double(k) * (Double(sampleRate) / 2) / Double(nBins - 1)
                let down = (freq - lower) / (center - lower)
                let up = (upper - freq) / (upper - center)
                result[m][k] = max(0, min(down, up)) * norm
            }
        }
        return result
    }

    func logMel(_ audio: [Float]) -> [Float] {
        let nFFT = WhisperRunner.nFFT, nMels = WhisperRunner.nMels, nFrames = WhisperRunner.nFrames
        let nBins = WhisperRunner.nBins, nSamples = WhisperRunner.nSamples
        let length = min(audio.count, nSamples)
        let pad = nFFT / 2
        var mel = [Float](repeating: 0, count: nMels * nFrames)
        var frame = [Double](repeating: 0, count: nFFT)
        var power = [Double](repeating: 0, count: nBins)
        let silentLog = Float(log10(1e-10))
        var maxValue = -Float.infinity

        // First non-zero bin range of each filter, to skip the zeros.
        let ranges: [(Int, Int)] = filters.map { filter in
            let first = filter.firstIndex(where: { $0 > 0 }) ?? 0
            let last = filter.lastIndex(where: { $0 > 0 }) ?? -1
            return (first, last)
        }

        for t in 0..<nFrames {
            let start = t * WhisperRunner.hop
            if start - pad >= length {
                for m in 0..<nMels { mel[m * nFrames + t] = silentLog }
                maxValue = max(maxValue, silentLog)
                continue
            }
            for n in 0..<nFFT {
                // Reflect-padded view of the zero-padded 30 s waveform.
                var i = start + n - pad
                if i < 0 { i = -i } else if i >= nSamples { i = 2 * (nSamples - 1) - i }
                frame[n] = (i < length ? Double(audio[i]) : 0) * window[n]
            }
            fft.forward(frame)
            for k in 0..<nBins { power[k] = fft.re[k] * fft.re[k] + fft.im[k] * fft.im[k] }
            for m in 0..<nMels {
                let (first, last) = ranges[m]
                var sum = 0.0
                if last >= first {
                    let filter = filters[m]
                    for k in first...last { sum += filter[k] * power[k] }
                }
                let value = Float(log10(max(sum, 1e-10)))
                mel[m * nFrames + t] = value
                if value > maxValue { maxValue = value }
            }
        }
        let floor = maxValue - 8
        for i in 0..<mel.count { mel[i] = (max(mel[i], floor) + 4) / 4 }
        return mel
    }

    // MARK: decoding

    private func tensor(_ values: [Float], _ shape: [Int]) throws -> ORTValue {
        let data = values.withUnsafeBufferPointer { NSMutableData(bytes: $0.baseAddress, length: $0.count * MemoryLayout<Float>.stride) }
        return try ORTValue(tensorData: data, elementType: .float, shape: shape.map { NSNumber(value: $0) })
    }

    private func tensor(_ values: [Int64], _ shape: [Int]) throws -> ORTValue {
        let data = values.withUnsafeBufferPointer { NSMutableData(bytes: $0.baseAddress, length: $0.count * MemoryLayout<Int64>.stride) }
        return try ORTValue(tensorData: data, elementType: .int64, shape: shape.map { NSNumber(value: $0) })
    }

    private func decodeTokens(_ ids: [Int]) -> String {
        var bytes: [UInt8] = []
        for id in ids where id < WhisperRunner.eot && id < tokens.count {
            for scalar in tokens[id].unicodeScalars {
                if let byte = byteOf[scalar.value] { bytes.append(byte) }
            }
        }
        return String(decoding: bytes, as: UTF8.self)
    }

    /// Stops runaway output such as the same few tokens repeated over and over.
    private func looping(_ ids: [Int]) -> Bool {
        for size in 1...12 {
            let repeats = size <= 2 ? 6 : 3
            if ids.count < size * repeats { continue }
            var same = true
            var r = 1
            while r < repeats && same {
                for i in 0..<size where ids[ids.count - 1 - i] != ids[ids.count - 1 - i - r * size] {
                    same = false
                    break
                }
                r += 1
            }
            if same { return true }
        }
        return false
    }

    func transcribe(_ audio: [Float], maxTokens: Int = 200) throws -> Result {
        let started = Date()
        let features = try tensor(logMel(audio), [1, WhisperRunner.nMels, WhisperRunner.nFrames])
        let encoded = try encoder.run(withInputs: ["input_features": features], outputNames: ["last_hidden_state"], runOptions: nil)
        guard let hidden = encoded["last_hidden_state"] else {
            throw NSError(domain: "Whisper", code: 2, userInfo: [NSLocalizedDescriptionKey: "Encoder gave no output"])
        }

        // The first step ignores the cache inputs; any well-formed tensor will do.
        let blank = try tensor([Float](repeating: 0, count: 8 * 64), [1, 8, 1, 64])
        var past: [String: ORTValue] = [:]
        var outputNames: Set<String> = ["logits"]
        for layer in 0..<layers {
            for part in ["decoder", "encoder"] {
                for kind in ["key", "value"] {
                    past["past_key_values.\(layer).\(part).\(kind)"] = blank
                    outputNames.insert("present.\(layer).\(part).\(kind)")
                }
            }
        }

        var generated: [Int] = []
        var logprobSum = 0.0
        var inputIds = WhisperRunner.prompt
        for step in 0..<maxTokens {
            var feeds = past
            feeds["input_ids"] = try tensor(inputIds, [1, inputIds.count])
            feeds["encoder_hidden_states"] = hidden
            feeds["use_cache"] = try tensor([step > 0 ? 1 : 0] as [Float], [1])
            let result = try decoder.run(withInputs: feeds, outputNames: outputNames, runOptions: nil)
            guard let logits = result["logits"] else { break }
            let shape = try logits.tensorTypeAndShapeInfo().shape.map { $0.intValue }
            let vocab = shape[2]
            let offset = (shape[1] - 1) * vocab
            let data = try logits.tensorData()
            let values = UnsafeBufferPointer(start: data.bytes.assumingMemoryBound(to: Float.self), count: data.length / MemoryLayout<Float>.stride)

            // Text tokens plus end-of-text; special and timestamp tokens are never wanted here.
            var best = -1
            var bestValue = -Float.infinity
            for id in 0...WhisperRunner.eot {
                if suppress.contains(id) || (step == 0 && beginSuppress.contains(id)) { continue }
                let value = values[offset + id]
                if value > bestValue {
                    bestValue = value
                    best = id
                }
            }
            var sumExp = 0.0
            for id in 0..<vocab { sumExp += exp(Double(values[offset + id] - bestValue)) }
            logprobSum += -log(sumExp)

            for layer in 0..<layers {
                for kind in ["key", "value"] {
                    past["past_key_values.\(layer).decoder.\(kind)"] = result["present.\(layer).decoder.\(kind)"]
                    if step == 0 {
                        past["past_key_values.\(layer).encoder.\(kind)"] = result["present.\(layer).encoder.\(kind)"]
                    }
                }
            }

            if best == WhisperRunner.eot || best < 0 { break }
            generated.append(best)
            inputIds = [Int64(best)]
            if looping(generated) { break }
        }

        return Result(
            text: decodeTokens(generated).trimmingCharacters(in: .whitespacesAndNewlines),
            tokens: generated.count,
            avgLogprob: generated.isEmpty ? 0 : logprobSum / Double(generated.count + 1),
            ms: Int(Date().timeIntervalSince(started) * 1000)
        )
    }
}

/// Mixed-radix FFT for sizes such as 400 (2⁴·5²): recursive Cooley–Tukey.
final class MixedRadixFFT {
    let size: Int
    private let cosTable: [Double]
    private let sinTable: [Double]
    private(set) var re: [Double]
    private(set) var im: [Double]
    private var input: [Double] = []

    init(size: Int) {
        self.size = size
        cosTable = (0..<size).map { cos(2 * Double.pi * Double($0) / Double(size)) }
        sinTable = (0..<size).map { -sin(2 * Double.pi * Double($0) / Double(size)) }
        re = [Double](repeating: 0, count: size)
        im = [Double](repeating: 0, count: size)
    }

    private func smallestFactor(_ n: Int) -> Int {
        var p = 2
        while p * p <= n {
            if n % p == 0 { return p }
            p += 1
        }
        return n
    }

    func forward(_ real: [Double]) {
        input = real
        transform(offset: 0, stride: 1, n: size, outOffset: 0)
    }

    private func transform(offset: Int, stride: Int, n: Int, outOffset: Int) {
        if n == 1 {
            re[outOffset] = input[offset]
            im[outOffset] = 0
            return
        }
        let p = smallestFactor(n)
        let m = n / p
        for q in 0..<p {
            transform(offset: offset + q * stride, stride: stride * p, n: m, outOffset: outOffset + q * m)
        }
        var tmpRe = [Double](repeating: 0, count: p)
        var tmpIm = [Double](repeating: 0, count: p)
        let step = size / n
        for k in 0..<m {
            for q in 0..<p {
                let index = outOffset + q * m + k
                let w = (q * k * step) % size
                let r = re[index], i = im[index]
                tmpRe[q] = r * cosTable[w] - i * sinTable[w]
                tmpIm[q] = r * sinTable[w] + i * cosTable[w]
            }
            for s in 0..<p {
                var sumRe = 0.0, sumIm = 0.0
                for q in 0..<p {
                    let w = (((q * s * m) % n) * step) % size
                    sumRe += tmpRe[q] * cosTable[w] - tmpIm[q] * sinTable[w]
                    sumIm += tmpRe[q] * sinTable[w] + tmpIm[q] * cosTable[w]
                }
                re[outOffset + s * m + k] = sumRe
                im[outOffset + s * m + k] = sumIm
            }
        }
    }
}

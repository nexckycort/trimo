import Foundation

struct LoudnessReading {
  let integratedLufs: Double?
  let truePeakDbtp: Double?
  var loudnessRangeLu: Double?
  var momentary: [Double] = []

  var values: [String: Any] {
    var result: [String: Any] = [
      "integratedLufs": NSNull(), "truePeakDbtp": NSNull(), "loudnessRangeLu": NSNull(), "momentary": momentary,
    ]
    if let integratedLufs { result["integratedLufs"] = integratedLufs }
    if let truePeakDbtp { result["truePeakDbtp"] = truePeakDbtp }
    if let loudnessRangeLu { result["loudnessRangeLu"] = loudnessRangeLu }
    return result
  }
}

struct LoudnessMeter {
  private static let absoluteGate = pow(10, (-70 + 0.691) / 10)
  private static let hopCapacity = 30
  private static let weights: [Int: [Double]] = [
    1: [1], 2: [1, 1], 6: [1, 1, 1, 0, 1.41, 1.41], 8: [1, 1, 1, 0, 1.41, 1.41, 1.41, 1.41],
  ]

  private let channels: Int
  private let hopFrames: Int
  private let weight: [Double]?
  private var shelves: [LoudnessFilter]
  private var highPasses: [LoudnessFilter]
  private var peaks: [TruePeak]
  private var hops = [Double](repeating: 0, count: hopCapacity)
  private var blocks: [Double] = []
  private var shortTerm: [Double] = []
  private var momentary: [Double] = []
  private var hopCount = 0
  private var frameCount = 0
  private var power = 0.0

  init(channels: Int, rate: Double) {
    self.channels = channels
    hopFrames = Int((rate / 10).rounded(.toNearestOrAwayFromZero))
    weight = Self.weights[channels]
    shelves = (0..<channels).map { _ in
      LoudnessFilter(b: (1.53512485958697, -2.69169618940638, 1.19839281085285), a: (1, -1.69065929318241, 0.73248077421585), rate: rate)
    }
    highPasses = (0..<channels).map { _ in
      LoudnessFilter(b: (1, -2, 1), a: (1, -1.99004745483398, 0.99007225036621), rate: rate)
    }
    peaks = (0..<channels).map { _ in TruePeak() }
  }

  mutating func add(_ samples: UnsafeBufferPointer<Float>) {
    var offset = 0
    while offset + channels <= samples.count {
      for channel in 0..<channels {
        let sample = samples[offset + channel]
        peaks[channel].add(sample)
        if let weight {
          let filtered = highPasses[channel].process(shelves[channel].process(Double(sample)))
          power += weight[channel] * filtered * filtered
        }
      }
      offset += channels
      frameCount += 1
      if frameCount < hopFrames { continue }
      hops[hopCount % Self.hopCapacity] = power
      hopCount += 1
      recordBlock()
      recordShortTerm()
      frameCount = 0
      power = 0
    }
  }

  mutating func finish() -> LoudnessReading {
    let integrated = Self.gated(blocks, ratio: 10)
    let range = Self.gated(shortTerm, ratio: 100).sorted()
    let peak = peaks.indices.map { peaks[$0].finish() }.max() ?? 0
    return LoudnessReading(
      integratedLufs: integrated.isEmpty ? nil : -0.691 + 10 * log10(Self.average(integrated)),
      truePeakDbtp: peak > 0 ? 20 * log10(peak) : nil,
      loudnessRangeLu: range.isEmpty ? nil : 10 * log10(Self.percentile(range, 0.95) / Self.percentile(range, 0.1)),
      momentary: momentary
    )
  }

  private mutating func recordBlock() {
    let length = 4
    guard hopCount >= length else {
      momentary.append(0)
      return
    }
    var sum = 0.0
    for i in 1...length { sum += hops[(hopCount - i) % Self.hopCapacity] }
    let mean = sum / Double(hopFrames * length)
    if mean >= Self.absoluteGate { blocks.append(mean) }
    momentary.append(mean >= Self.absoluteGate ? mean : 0)
  }

  private mutating func recordShortTerm() {
    let length = Self.hopCapacity
    guard hopCount >= length else { return }
    var sum = 0.0
    for i in 1...length { sum += hops[(hopCount - i) % Self.hopCapacity] }
    let mean = sum / Double(hopFrames * length)
    if mean >= Self.absoluteGate { shortTerm.append(mean) }
  }

  private static func percentile(_ sorted: [Double], _ fraction: Double) -> Double {
    sorted[Int((Double(sorted.count - 1) * fraction).rounded(.toNearestOrAwayFromZero))]
  }

  private static func gated(_ values: [Double], ratio: Double) -> [Double] {
    guard !values.isEmpty else { return [] }
    let threshold = average(values) / ratio
    return values.filter { $0 >= threshold }
  }

  private static func average(_ values: [Double]) -> Double {
    values.reduce(0, +) / Double(values.count)
  }
}

private struct LoudnessFilter {
  private let b0: Double
  private let b1: Double
  private let b2: Double
  private let a1: Double
  private let a2: Double
  private var z1 = 0.0
  private var z2 = 0.0

  init(b: (Double, Double, Double), a: (Double, Double, Double), rate: Double) {
    let plus = 1 + rate / 48_000
    let minus = 1 - rate / 48_000
    func remap(_ t: (Double, Double, Double)) -> (Double, Double, Double) {
      (
        t.0 * plus * plus + t.1 * plus * minus + t.2 * minus * minus,
        2 * (t.0 + t.2) * plus * minus + t.1 * (plus * plus + minus * minus),
        t.0 * minus * minus + t.1 * plus * minus + t.2 * plus * plus
      )
    }
    let rb = remap(b)
    let ra = remap(a)
    b0 = rb.0 / ra.0
    b1 = rb.1 / ra.0
    b2 = rb.2 / ra.0
    a1 = ra.1 / ra.0
    a2 = ra.2 / ra.0
  }

  mutating func process(_ sample: Double) -> Double {
    let weighted = b0 * sample + z1
    z1 = b1 * sample - a1 * weighted + z2
    z2 = b2 * sample - a2 * weighted
    return weighted
  }
}

private struct TruePeak {
  private static let taps = 16
  private static let phases: [[Double]] = [0.25, 0.5, 0.75].map { fraction in
    let coefficients = (0..<taps).map { index -> Double in
      let x = Double(index - (taps / 2 - 1)) - fraction
      let sinc = sin(Double.pi * x) / (Double.pi * x)
      return sinc * (0.42 + 0.5 * cos(Double.pi * x / 8) + 0.08 * cos(Double.pi * x / 4))
    }
    let gain = coefficients.reduce(0, +)
    return coefficients.map { $0 / gain }
  }

  private var history = [Float](repeating: 0, count: taps * 2)
  private var cursor = 0
  private var peak = 0.0

  mutating func add(_ sample: Float) {
    let taps = Self.taps
    history[cursor] = sample
    history[cursor + taps] = sample
    cursor = (cursor + 1) % taps
    peak = max(peak, Double(abs(sample)))
    for phase in Self.phases {
      var interpolated = 0.0
      for i in 0..<taps { interpolated += phase[i] * Double(history[cursor + i]) }
      peak = max(peak, abs(interpolated))
    }
  }

  mutating func finish() -> Double {
    for _ in 0..<Self.taps { add(0) }
    return peak
  }
}

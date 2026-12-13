import Foundation

enum CleanupParams {
  static let controlFrames = 32
  static let noiseSplitsHz: [Double] = [250, 1000, 3000, 6000]
  static let noiseMaxSplitRatio = 0.45
  static let noiseDepthDb = 24.0
  static let noiseEnvelopeMs = 20.0
  static let noiseWarmupMs = 60.0
  static let noiseFloorRiseDbPerS = 4.0
  static let noiseFloorMinPower = 1e-9
  static let noiseClosedDb = 4.0
  static let noiseOpenDb = 10.0
  static let noiseAttackMs = 5.0
  static let noiseReleaseMs = 150.0
  static let voiceHighpassHz = 80.0
  static let voiceHighpassQ = 0.5.squareRoot()
  static let voicePresenceHz = 3200.0
  static let voicePresenceDb = 3.0
  static let voicePresenceQ = 0.9
  static let voiceThresholdDb = -18.0
  static let voiceRatio = 2.0
  static let voiceKneeDb = 6.0
  static let voiceAttackMs = 10.0
  static let voiceReleaseMs = 150.0
  static let voiceMakeupDb = 2.0
}

struct Biquad {
  private var b0 = 1.0
  private var b1 = 0.0
  private var b2 = 0.0
  private var a1 = 0.0
  private var a2 = 0.0
  private var z1 = 0.0
  private var z2 = 0.0

  mutating func tick(_ x: Double) -> Double {
    let y = b0 * x + z1
    z1 = b1 * x - a1 * y + z2
    z2 = b2 * x - a2 * y
    return y
  }

  static func lowpass(rate: Double, hz: Double, q: Double) -> Biquad {
    let (c, alpha) = angle(rate, hz, q)
    return make((1 - c) / 2, 1 - c, (1 - c) / 2, 1 + alpha, -2 * c, 1 - alpha)
  }

  static func highpass(rate: Double, hz: Double, q: Double) -> Biquad {
    let (c, alpha) = angle(rate, hz, q)
    return make((1 + c) / 2, -(1 + c), (1 + c) / 2, 1 + alpha, -2 * c, 1 - alpha)
  }

  static func peaking(rate: Double, hz: Double, q: Double, gainDb: Double) -> Biquad {
    let (c, alpha) = angle(rate, hz, q)
    let a = pow(10, gainDb / 40)
    return make(1 + alpha * a, -2 * c, 1 - alpha * a, 1 + alpha / a, -2 * c, 1 - alpha / a)
  }

  private static func angle(_ rate: Double, _ hz: Double, _ q: Double) -> (Double, Double) {
    let w = 2 * Double.pi * hz / rate
    return (cos(w), sin(w) / (2 * q))
  }

  private static func make(_ b0: Double, _ b1: Double, _ b2: Double, _ a0: Double, _ a1: Double, _ a2: Double) -> Biquad {
    var filter = Biquad()
    filter.b0 = b0 / a0
    filter.b1 = b1 / a0
    filter.b2 = b2 / a0
    filter.a1 = a1 / a0
    filter.a2 = a2 / a0
    return filter
  }
}

final class NoiseReduction {
  private let splits: [Double]
  private let bands: Int
  private var lowLeft: [Biquad]
  private var lowRight: [Biquad]
  private var bandLeft: [Double]
  private var bandRight: [Double]
  private var power: [Double]
  private var floor: [Double]
  private var goal: [Double]
  private var gain: [Double]
  private var step: [Double]
  private let envelope: Double
  private let attack: Double
  private let release: Double
  private let rise: Double
  private let depthDb: Double
  private var phase = 0
  private var warmup: Int

  private(set) var outLeft = 0.0
  private(set) var outRight = 0.0

  init(rate: Double, amount: Double) {
    let cuts = CleanupParams.noiseSplitsHz.filter { $0 < rate * CleanupParams.noiseMaxSplitRatio }
    let count = cuts.count + 1
    let zeros = Array(repeating: 0.0, count: count)
    let ones = Array(repeating: 1.0, count: count)
    splits = cuts
    bands = count
    lowLeft = cuts.map { Biquad.lowpass(rate: rate, hz: $0, q: 0.5.squareRoot()) }
    lowRight = lowLeft
    bandLeft = zeros
    bandRight = zeros
    power = zeros
    floor = Array(repeating: .infinity, count: count)
    goal = ones
    gain = ones
    step = zeros
    let controlSeconds = Double(CleanupParams.controlFrames) / rate
    envelope = 1 - exp(-1 / (rate * (CleanupParams.noiseEnvelopeMs / 1000)))
    attack = 1 - exp(-controlSeconds / (CleanupParams.noiseAttackMs / 1000))
    release = 1 - exp(-controlSeconds / (CleanupParams.noiseReleaseMs / 1000))
    rise = pow(10, CleanupParams.noiseFloorRiseDbPerS * controlSeconds / 10)
    depthDb = CleanupParams.noiseDepthDb * min(max(amount, 0), 1)
    warmup = Int((rate * (CleanupParams.noiseWarmupMs / 1000) / Double(CleanupParams.controlFrames)).rounded(.up))
  }

  func tick(_ left: Double, _ right: Double) {
    var restLeft = left
    var restRight = right
    for split in 0..<splits.count {
      let lowL = lowLeft[split].tick(restLeft)
      let lowR = lowRight[split].tick(restRight)
      bandLeft[split] = lowL
      bandRight[split] = lowR
      restLeft -= lowL
      restRight -= lowR
    }
    bandLeft[bands - 1] = restLeft
    bandRight[bands - 1] = restRight
    var sumLeft = 0.0
    var sumRight = 0.0
    for band in 0..<bands {
      let bl = bandLeft[band]
      let br = bandRight[band]
      let mid = 0.5 * (bl + br)
      power[band] += envelope * (mid * mid - power[band])
      gain[band] += step[band]
      sumLeft += gain[band] * bl
      sumRight += gain[band] * br
    }
    outLeft = sumLeft
    outRight = sumRight
    phase += 1
    if phase == CleanupParams.controlFrames {
      phase = 0
      control()
    }
  }

  private func control() {
    if warmup > 0 {
      warmup -= 1
      for band in 0..<bands { floor[band] = max(CleanupParams.noiseFloorMinPower, power[band]) }
      return
    }
    for band in 0..<bands {
      let level = power[band]
      let tracked = max(CleanupParams.noiseFloorMinPower, min(level, floor[band] * rise))
      floor[band] = tracked
      let aboveDb = 10 * log10(max(level, 1e-30) / tracked)
      let open = min(1, max(0, (aboveDb - CleanupParams.noiseClosedDb) / (CleanupParams.noiseOpenDb - CleanupParams.noiseClosedDb)))
      let target = pow(10, -(depthDb * (1 - open)) / 20)
      let previous = goal[band]
      let next = previous + (target - previous) * (target > previous ? attack : release)
      goal[band] = next
      step[band] = (next - gain[band]) / Double(CleanupParams.controlFrames)
    }
  }
}

final class EnhanceVoice {
  private var highLeft: Biquad
  private var highRight: Biquad
  private var presenceLeft: Biquad
  private var presenceRight: Biquad
  private let attack: Double
  private let release: Double
  private let slope: Double
  private let makeup: Double
  private var level = 0.0
  private var gain: Double
  private var step = 0.0
  private var phase = 0

  private(set) var outLeft = 0.0
  private(set) var outRight = 0.0

  init(rate: Double) {
    let high = Biquad.highpass(rate: rate, hz: CleanupParams.voiceHighpassHz, q: CleanupParams.voiceHighpassQ)
    let presence = Biquad.peaking(
      rate: rate,
      hz: CleanupParams.voicePresenceHz,
      q: CleanupParams.voicePresenceQ,
      gainDb: CleanupParams.voicePresenceDb
    )
    highLeft = high
    highRight = high
    presenceLeft = presence
    presenceRight = presence
    attack = 1 - exp(-1 / (rate * (CleanupParams.voiceAttackMs / 1000)))
    release = 1 - exp(-1 / (rate * (CleanupParams.voiceReleaseMs / 1000)))
    slope = 1 - 1 / CleanupParams.voiceRatio
    let boost = pow(10, CleanupParams.voiceMakeupDb / 20)
    makeup = boost
    gain = boost
  }

  func tick(_ left: Double, _ right: Double) {
    let l = presenceLeft.tick(highLeft.tick(left))
    let r = presenceRight.tick(highRight.tick(right))
    let peak = max(abs(l), abs(r))
    level += (peak - level) * (peak > level ? attack : release)
    gain += step
    outLeft = l * gain
    outRight = r * gain
    phase += 1
    if phase == CleanupParams.controlFrames {
      phase = 0
      control()
    }
  }

  private func control() {
    let over = 20 * log10(max(level, 1e-9)) - CleanupParams.voiceThresholdDb
    let knee = CleanupParams.voiceKneeDb
    let reduction: Double
    if 2 * over < -knee {
      reduction = 0
    } else if 2 * over <= knee {
      reduction = slope * pow(over + knee / 2, 2) / (2 * knee)
    } else {
      reduction = slope * over
    }
    step = (makeup * pow(10, -reduction / 20) - gain) / Double(CleanupParams.controlFrames)
  }
}

final class DuckGain {
  private let floor: Double
  private let starts: [Int64]
  private let ends: [Int64]
  private let attack: Int64
  private let release: Int64
  private var cursor = 0
  private var lastFrame = Int64.min

  init(_ duck: TimelineDuck, rate: Double) {
    func frames(_ us: Double) -> Int64 { Int64((us / 1_000_000 * rate).rounded()) }
    floor = pow(10, -duck.amountDb / 20)
    starts = duck.ranges.map { frames($0.startUs) }
    ends = duck.ranges.map { frames($0.endUs) }
    attack = max(1, frames(duck.attackUs))
    release = max(1, frames(duck.releaseUs))
  }

  func gain(at frame: Int64) -> Double {
    let next = indexAfter(frame)
    var level = 0.0
    if next > 0 {
      let since = frame - ends[next - 1]
      if since < 0 {
        level = 1
      } else if since < release {
        level = smooth(1 - Double(since) / Double(release))
      }
    }
    if next < starts.count {
      let until = starts[next] - frame
      if until < attack { level = max(level, smooth(1 - Double(until) / Double(attack))) }
    }
    return 1 - (1 - floor) * level
  }

  private func indexAfter(_ frame: Int64) -> Int {
    if frame < lastFrame {
      var low = 0
      var high = starts.count
      while low < high {
        let middle = (low + high) / 2
        if starts[middle] <= frame { low = middle + 1 } else { high = middle }
      }
      cursor = low
    } else {
      while cursor < starts.count && starts[cursor] <= frame { cursor += 1 }
    }
    lastFrame = frame
    return cursor
  }

  private func smooth(_ t: Double) -> Double { t * t * (3 - 2 * t) }
}

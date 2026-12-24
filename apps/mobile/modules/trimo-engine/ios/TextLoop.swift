import Foundation

struct TimelineTextLoop: Decodable, Equatable {
  private static let rampUs = 200_000.0
  private static let periodsUs = [
    "pulse": 1_200_000.0,
    "float": 3_000_000.0,
    "blink": 1_000_000.0,
    "shake": 160_000.0,
    "bounce": 800_000.0,
    "wave": 1_600_000.0,
    "glow": 1_500_000.0,
  ]

  let kind: String
  let speed: Double

  func apply(to state: inout TextAnimationState, timeUs: Double, fromUs: Double, toUs: Double) {
    guard let periodUs = Self.periodsUs[kind], timeUs > fromUs, timeUs < toUs else { return }
    let rampUs = min(Self.rampUs, (toUs - fromUs) / 2)
    let strength = min(1, min((timeUs - fromUs) / rampUs, (toUs - timeUs) / rampUs))
    let turn = (timeUs - fromUs) * speed / periodUs * 2 * .pi
    let swell = (1 - cos(turn)) / 2
    switch kind {
    case "pulse":
      state.scale *= 1 + strength * 0.08 * sin(turn)
    case "float":
      state.dy += strength * 0.012 * sin(turn)
    case "blink":
      state.opacity *= 1 - strength * 0.85 * swell
    case "shake":
      state.dx += strength * 0.004 * sin(turn)
      state.dy += strength * 0.003 * sin(turn * 1.37)
      state.rotation += strength * 1.5 * sin(turn * 0.71)
    case "bounce":
      state.dy -= strength * 0.04 * abs(sin(turn / 2))
    case "wave":
      state.wave = strength
      state.wavePhase = turn
    case "glow":
      state.glow = max(state.glow, strength * swell)
    default:
      break
    }
  }
}

extension TimelineText {
  private static let cursorBlinkUs = 500_000.0

  func showsCursor(at timeUs: Double, inUs: Double, outUs: Double) -> Bool {
    if outUs > 0, timeUs >= endUs - outUs {
      return animOut.kind == "typewriter" && animOut.cursor == true
    }
    guard animIn.kind == "typewriter", animIn.cursor == true else { return false }
    let idleUs = timeUs - startUs - inUs
    return idleUs < 0 || idleUs.truncatingRemainder(dividingBy: Self.cursorBlinkUs * 2) >= Self.cursorBlinkUs
  }
}

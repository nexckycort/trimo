export class Biquad {
  private b0 = 1
  private b1 = 0
  private b2 = 0
  private a1 = 0
  private a2 = 0
  private z1 = 0
  private z2 = 0

  tick(x: number) {
    const y = this.b0 * x + this.z1
    this.z1 = this.b1 * x - this.a1 * y + this.z2
    this.z2 = this.b2 * x - this.a2 * y
    return y
  }

  lowpass(rate: number, hz: number, q: number) {
    const { cos, alpha } = angle(rate, hz, q)
    return this.set(
      (1 - cos) / 2,
      1 - cos,
      (1 - cos) / 2,
      1 + alpha,
      -2 * cos,
      1 - alpha
    )
  }

  highpass(rate: number, hz: number, q: number) {
    const { cos, alpha } = angle(rate, hz, q)
    return this.set(
      (1 + cos) / 2,
      -(1 + cos),
      (1 + cos) / 2,
      1 + alpha,
      -2 * cos,
      1 - alpha
    )
  }

  peaking(rate: number, hz: number, q: number, gainDb: number) {
    const { cos, alpha } = angle(rate, hz, q)
    const a = 10 ** (gainDb / 40)
    return this.set(
      1 + alpha * a,
      -2 * cos,
      1 - alpha * a,
      1 + alpha / a,
      -2 * cos,
      1 - alpha / a
    )
  }

  private set(
    b0: number,
    b1: number,
    b2: number,
    a0: number,
    a1: number,
    a2: number
  ) {
    this.b0 = b0 / a0
    this.b1 = b1 / a0
    this.b2 = b2 / a0
    this.a1 = a1 / a0
    this.a2 = a2 / a0
    return this
  }
}

const angle = (rate: number, hz: number, q: number) => {
  const w = (2 * Math.PI * hz) / rate
  return { cos: Math.cos(w), alpha: Math.sin(w) / (2 * q) }
}

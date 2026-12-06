import {
  type CaptureCommand,
  type CapturedPcm,
  RECORDING_BLOCK_FRAMES,
} from './recording-protocol'

declare class AudioWorkletProcessor {
  readonly port: MessagePort
}

declare const registerProcessor: (
  name: string,
  processor: typeof VoiceCapture
) => void

class VoiceCapture extends AudioWorkletProcessor {
  private destination: MessagePort | null = null
  private pcm = new Float32Array(RECORDING_BLOCK_FRAMES)
  private frames = 0
  private energy = 0
  private recording = false

  constructor() {
    super()
    this.port.addEventListener(
      'message',
      ({ data }: MessageEvent<CaptureCommand>) => {
        if (data.type === 'connect') this.destination = data.port
        if (data.type === 'start') this.recording = true
        if (data.type === 'stop') {
          this.recording = false
          if (this.frames > 0) this.flush()
          this.destination?.postMessage(
            { type: 'end' } satisfies CapturedPcm,
            []
          )
        }
      }
    )
    this.port.start()
  }

  process(inputs: Float32Array[][]) {
    const channel = inputs[0]?.[0]
    if (!this.recording || !channel) return true
    for (let index = 0; index < channel.length; index++) {
      const sample = channel[index]!
      this.pcm[this.frames++] = sample
      this.energy += sample * sample
      if (this.frames === this.pcm.length) this.flush()
    }
    return true
  }

  private flush() {
    this.port.postMessage(Math.sqrt(this.energy / this.frames), [])
    this.destination?.postMessage(
      { type: 'pcm', pcm: this.pcm, frames: this.frames } satisfies CapturedPcm,
      [this.pcm.buffer]
    )
    this.pcm = new Float32Array(RECORDING_BLOCK_FRAMES)
    this.frames = 0
    this.energy = 0
  }
}

registerProcessor('trimo-voice-capture', VoiceCapture)

declare module '*stretch-factory.mjs' {
  export default function createModule(): Promise<{
    heap: Int8Array
    presetDefault(channels: number, rate: number): void
    inputLatency(): number
    outputLatency(): number
    setBuffers(channels: number, length: number): number
    seek(frames: number, speed: number): void
    process(input: number, output: number): void
  }>
}

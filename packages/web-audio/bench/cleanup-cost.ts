import { createCleanupChain } from '../src/cleanup/chain.ts'

const RATE = 48_000
const QUANTUM = 128
const SECONDS = 30

const measure = (noiseReduction: number, enhance: boolean) => {
  const left = new Float32Array(QUANTUM)
  const right = new Float32Array(QUANTUM)
  const chain = createCleanupChain(RATE)
  chain.configure({ noiseReduction, enhance })
  let phase = 0
  const fill = () => {
    for (let i = 0; i < QUANTUM; i++) {
      left[i] = 0.2 * Math.sin(phase * 0.05) + 0.01 * Math.sin(phase * 1.3)
      right[i] = left[i] ?? 0
      phase++
    }
  }
  for (let warm = 0; warm < 2000; warm++) {
    fill()
    chain.process(left, right, QUANTUM)
  }
  const quanta = (SECONDS * RATE) / QUANTUM
  let spent = 0
  for (let n = 0; n < quanta; n++) {
    fill()
    const began = performance.now()
    chain.process(left, right, QUANTUM)
    spent += performance.now() - began
  }
  const perQuantumUs = (spent / quanta) * 1000
  const budgetUs = (QUANTUM / RATE) * 1e6
  return `${perQuantumUs.toFixed(1)} µs per ${QUANTUM}-frame quantum, ${((100 * perQuantumUs) / budgetUs).toFixed(2)}% of one core`
}

console.log('noise reduction 0.5:', measure(0.5, false))
console.log('enhance voice:      ', measure(0, true))
console.log('both:               ', measure(0.5, true))

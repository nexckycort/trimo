// Soft budget: entries used this tick may exceed it rather than be destroyed mid-frame.
export class RasterCache<K, V> {
  private entries = new Map<K, { value: V; bytes: number; tick: number }>()
  private tick = 0
  private total = 0
  private readonly budget: number
  private readonly release: (value: V) => void
  constructor(budget: number, release: (value: V) => void) {
    this.budget = budget
    this.release = release
  }
  get bytes() {
    return this.total
  }
  beginTick() {
    this.tick++
  }
  get(key: K) {
    const entry = this.entries.get(key)
    if (!entry) return undefined
    entry.tick = this.tick
    // Map iteration order is least-recently-used first.
    this.entries.delete(key)
    this.entries.set(key, entry)
    return entry.value
  }
  put(key: K, value: V, bytes: number) {
    this.remove(key)
    this.entries.set(key, { value, bytes, tick: this.tick })
    this.total += bytes
  }
  remove(key: K) {
    const entry = this.entries.get(key)
    if (!entry) return
    this.entries.delete(key)
    this.total -= entry.bytes
    this.release(entry.value)
  }
  endTick() {
    if (this.total <= this.budget) return
    for (const [key, entry] of this.entries) {
      if (entry.tick === this.tick) continue
      this.remove(key)
      if (this.total <= this.budget) break
    }
  }
  retain(keys: ReadonlySet<K>) {
    for (const key of this.entries.keys()) if (!keys.has(key)) this.remove(key)
  }
  clear() {
    for (const key of this.entries.keys()) this.remove(key)
  }
}

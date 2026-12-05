self.addEventListener(
  'message',
  (event: MessageEvent<{ clock: Int32Array; origin: number }>) => {
    const clock = event.data.clock
    const offset = performance.timeOrigin - event.data.origin
    while (Atomics.load(clock, 1)) {
      Atomics.store(clock, 0, Math.round((offset + performance.now()) * 1000))
    }
  }
)

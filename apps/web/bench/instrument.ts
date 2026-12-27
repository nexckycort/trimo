declare global {
  interface Window {
    trimoBench: {
      commits: number
      longTasks: number[]
      lastMove: number
      frames: number[]
    }
  }
}

export const instrument = (mode: 'editor' | 'timeline') => {
  const state: Window['trimoBench'] = {
    commits: 0,
    longTasks: [],
    lastMove: 0,
    frames: [],
  }
  Object.assign(window, { trimoBench: state })
  Object.assign(window, {
    __REACT_DEVTOOLS_GLOBAL_HOOK__: {
      supportsFiber: true,
      isDisabled: false,
      renderers: new Map(),
      inject: () => 1,
      checkDCE: () => {},
      onScheduleFiberRoot: () => {},
      onCommitFiberRoot: () => {
        state.commits++
      },
      onCommitFiberUnmount: () => {},
      onPostCommitFiberRoot: () => {},
    },
  })
  new PerformanceObserver((list) =>
    list.getEntries().forEach((entry) => state.longTasks.push(entry.duration))
  ).observe({ type: 'longtask', buffered: true })
  if (mode === 'timeline') {
    const record = (time: number) => {
      state.frames.push(time)
      requestAnimationFrame(record)
    }
    requestAnimationFrame(record)
    return
  }
  addEventListener(
    'pointermove',
    (event) => {
      state.lastMove = performance.timeOrigin + event.timeStamp
    },
    { capture: true }
  )
}

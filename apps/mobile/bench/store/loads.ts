import type { StateCreator, StoreApi } from 'zustand/vanilla'
import { mountSelector } from './mount.ts'

export type MakeStore = <T>(init: StateCreator<T>) => StoreApi<T>

type Load = {
  name: string
  detail: string
  prepare: (make: MakeStore) => () => number
}

const CLIPS = 60
const EDITOR_SUBSCRIBERS = 92
const TOOL_SUBSCRIBERS = 14
const VISIBLE_CARDS = 24
const STORES = 36

type Clip = { id: string; inUs: number; outUs: number }

type Editor = {
  project: { name: string; clips: readonly Clip[] }
  selectedClipId: string | null
}

const editorEdits: Load = {
  name: 'editor edits',
  detail: `${EDITOR_SUBSCRIBERS} selectors on a ${CLIPS}-clip project, 200 edits and selections`,
  prepare: (make) => {
    const store = make<Editor>(() => ({
      project: {
        name: 'bench',
        clips: Array.from({ length: CLIPS }, (_, index) => ({
          id: `clip-${index}`,
          inUs: 0,
          outUs: 1_000_000,
        })),
      },
      selectedClipId: null,
    }))
    const subscribers = Array.from(
      { length: EDITOR_SUBSCRIBERS },
      (_, index) => {
        const id = `clip-${index % CLIPS}`
        if (index % 4 === 0)
          return mountSelector(store, (state) => state.selectedClipId === id)
        if (index % 4 === 1)
          return mountSelector(store, (state) =>
            state.project.clips.find((clip) => clip.id === id)
          )
        if (index % 4 === 2)
          return mountSelector(store, (state) => state.project.clips.length)
        return mountSelector(store, (state) => state.project)
      }
    )
    return () => {
      for (let step = 0; step < 200; step++) {
        const at = step % CLIPS
        if (step % 2 === 0) store.setState({ selectedClipId: `clip-${at}` })
        else
          store.setState((state) => ({
            project: {
              ...state.project,
              clips: state.project.clips.map((clip, index) =>
                index === at ? { ...clip, outUs: clip.outUs + 1 } : clip
              ),
            },
          }))
      }
      return subscribers.reduce(
        (total, subscriber) => total + subscriber.mounted.renders,
        0
      )
    }
  },
}

type Tools = {
  panelId: string | null
  menu: string | null
  controlsHeight: number
  openPanel: (panelId: string) => void
  closePanel: () => void
  openMenu: (menu: string) => void
  setControlsHeight: (controlsHeight: number) => void
}

const toolPanels: Load = {
  name: 'tool panels',
  detail: `${TOOL_SUBSCRIBERS} selectors and the session listener, 1,000 actions`,
  prepare: (make) => {
    const store = make<Tools>((set) => ({
      panelId: null,
      menu: null,
      controlsHeight: 0,
      openPanel: (panelId) => set({ panelId }),
      closePanel: () => set({ panelId: null }),
      openMenu: (menu) => set({ menu, panelId: null }),
      setControlsHeight: (controlsHeight) => set({ controlsHeight }),
    }))
    const subscribers = Array.from({ length: TOOL_SUBSCRIBERS }, (_, index) =>
      index % 2 === 0
        ? mountSelector(store, (state) => state.panelId === `tool-${index}`)
        : mountSelector(store, (state) => state.menu)
    )
    const session = { saves: 0 }
    store.subscribe((tools, previous) => {
      if (tools.menu !== previous.menu || tools.panelId !== previous.panelId)
        session.saves += 1
    })
    return () => {
      for (let step = 0; step < 1000; step++) {
        const tools = store.getState()
        if (step % 4 === 0) tools.openPanel(`tool-${step % TOOL_SUBSCRIBERS}`)
        else if (step % 4 === 1) tools.setControlsHeight(step % 7)
        else if (step % 4 === 2) tools.closePanel()
        else tools.openMenu(`menu-${step % 3}`)
      }
      return subscribers.reduce(
        (total, subscriber) => total + subscriber.mounted.renders,
        session.saves
      )
    }
  },
}

const unchangedUpdates: Load = {
  name: 'unchanged updates',
  detail: `${EDITOR_SUBSCRIBERS} selectors, 1,000 updates that return the same state`,
  prepare: (make) => {
    const store = make<{ revision: number }>(() => ({ revision: 0 }))
    const subscribers = Array.from({ length: EDITOR_SUBSCRIBERS }, () =>
      mountSelector(store, (state) => state.revision)
    )
    return () => {
      for (let step = 0; step < 1000; step++) store.setState((state) => state)
      return subscribers.reduce(
        (total, subscriber) => total + subscriber.mounted.renders,
        0
      )
    }
  },
}

const card = (store: StoreApi<Record<string, string | null>>, key: string) =>
  mountSelector(store, (covers) => covers[key])

const coverCache: Load = {
  name: 'cover cache',
  detail: `${VISIBLE_CARDS} cards scrolling through 300 covers, one mount and unmount per cover`,
  prepare: (make) => () => {
    const store = make<Record<string, string | null>>(() => ({}))
    const cards = Array.from({ length: VISIBLE_CARDS }, (_, index) =>
      card(store, `cover-${index}`)
    )
    const renders = { total: 0 }
    for (let step = 0; step < 300; step++) {
      store.setState({ [`cover-${step}`]: `file:///cover-${step}.jpg` })
      const left = cards.shift()
      left?.unmount()
      renders.total += left?.mounted.renders ?? 0
      cards.push(card(store, `cover-${step + VISIBLE_CARDS}`))
    }
    return renders.total + Object.keys(store.getState()).length
  },
}

const previewSync: Load = {
  name: 'preview sync',
  detail:
    '1,000 timeline revisions, each with a waiter that unsubscribes itself',
  prepare: (make) => {
    const store = make<{ sent: number; applied: number }>(() => ({
      sent: 0,
      applied: 0,
    }))
    return () => {
      const done = { count: 0 }
      for (let step = 0; step < 1000; step++) {
        const from = store.getState().sent
        const unsubscribe = store.subscribe((state) => {
          if (state.sent <= from || state.applied !== state.sent) return
          unsubscribe()
          done.count += 1
        })
        store.setState({ sent: from + 1 })
        store.setState({ applied: from + 1 })
      }
      return done.count
    }
  },
}

const startup: Load = {
  name: 'startup',
  detail: `create ${STORES} stores with actions and read each once`,
  prepare: (make) => () =>
    Array.from({ length: STORES }, (_, index) =>
      make<{ value: number; bump: () => void }>((set) => ({
        value: index,
        bump: () => set((state) => ({ value: state.value + 1 })),
      }))
    ).reduce((total, store) => {
      store.getState().bump()
      return total + store.getState().value
    }, 0),
}

export const LOADS: readonly Load[] = [
  editorEdits,
  toolPanels,
  unchangedUpdates,
  coverCache,
  previewSync,
  startup,
]

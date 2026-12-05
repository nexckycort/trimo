import { expect, test } from 'bun:test'
import {
  commit,
  createHistory,
  createProject,
  encodeProject,
  type History,
  type Project,
  undo,
} from '@trimo/core'
import {
  decodeHistory,
  encodeHistory,
  NO_SAVED_STEPS,
  redoStep,
  undoStep,
} from './undo-history'

const named = (name: string, updatedAt: number): Project => ({
  ...createProject({ id: 'p1', name: 'Test', now: 0 }),
  updatedAt,
  name,
})

const edited = (steps: number) =>
  Array.from({ length: steps }, (_, index) => index + 1).reduce(
    (history, at) => commit(history, named('Test', at)),
    createHistory(named('Test', 0))
  )

const reopened = (history: History<Project>) => ({
  history: createHistory(history.present),
  savedSteps: decodeHistory(
    encodeHistory({ history, savedSteps: NO_SAVED_STEPS }),
    history.present
  ),
})

test('undo keeps working after the project is reopened', () => {
  const once = undoStep(reopened(edited(2)))
  expect(once.history.present.updatedAt).toBe(1)
  const twice = undoStep(once)
  expect(twice.history.present.updatedAt).toBe(0)
  expect(undoStep(twice)).toEqual(twice)
})

test('redo keeps working after the project is reopened', () => {
  const back = reopened(undo(undo(edited(2))))
  expect(back.history.present.updatedAt).toBe(0)
  const once = redoStep(back)
  expect(once.history.present.updatedAt).toBe(1)
  expect(redoStep(once).history.present.updatedAt).toBe(2)
})

test('a step undone after reopening can be redone', () => {
  const back = undoStep(reopened(edited(2)))
  expect(redoStep(back).history.present.updatedAt).toBe(2)
})

test('steps made after reopening are undone before the saved ones', () => {
  const opened = reopened(edited(1))
  const live = {
    ...opened,
    history: commit(opened.history, named('Test', 5)),
  }
  const once = undoStep(live)
  expect(once.history.present.updatedAt).toBe(1)
  expect(undoStep(once).history.present.updatedAt).toBe(0)
})

test('saved steps survive a second reopening without being undone', () => {
  const first = reopened(edited(2))
  const second = {
    history: createHistory(first.history.present),
    savedSteps: decodeHistory(encodeHistory(first), first.history.present),
  }
  expect(undoStep(undoStep(second)).history.present.updatedAt).toBe(0)
})

test('a history saved for another state of the project is ignored', () => {
  const history = encodeHistory({
    history: edited(2),
    savedSteps: NO_SAVED_STEPS,
  })
  expect(decodeHistory(history, named('Test', 9))).toBe(NO_SAVED_STEPS)
  expect(decodeHistory('not json', named('Test', 2))).toBe(NO_SAVED_STEPS)
  expect(decodeHistory(null, named('Test', 2))).toBe(NO_SAVED_STEPS)
})

test('only the newest steps that fit the budget are saved', () => {
  const history = edited(10)
  const stepBytes = encodeProject(history.present).length
  const saved = decodeHistory(
    encodeHistory({ history, savedSteps: NO_SAVED_STEPS }, stepBytes * 3 + 1),
    history.present
  )
  expect(saved.past.map((step) => JSON.parse(step).updatedAt)).toEqual([
    7, 8, 9,
  ])
})

test('a damaged saved step ends the undo history instead of breaking the project', () => {
  const opened = {
    history: createHistory(named('Test', 2)),
    savedSteps: { past: [encodeProject(named('Test', 1)), '{'], future: [] },
  }
  const stopped = undoStep(opened)
  expect(stopped.history).toBe(opened.history)
  expect(stopped.savedSteps.past).toEqual([])
})

test('undoing to a saved step keeps a name given from the projects list', () => {
  const opened = reopened(edited(1))
  const renamed = {
    ...opened,
    history: createHistory({ ...opened.history.present, name: 'Holiday' }),
  }
  expect(undoStep(renamed).history.present.name).toBe('Holiday')
})

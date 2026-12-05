import type { Project } from '@trimo/core'
import { AppState } from 'react-native'
import { createLatestWriter } from './latest-writer'
import { saveProject } from './project-storage'

// Android stops JS timers while the activity is paused, so a save scheduled in the background would never run.
const writer = createLatestWriter(saveProject, (run) =>
  AppState.currentState === 'active' ? setTimeout(run, 0) : run()
)

export const scheduleSave = (project: Project) => writer.schedule(project)

export const flushSave = () => writer.flush()

AppState.addEventListener('change', (state) => {
  if (state !== 'active') void flushSave()
})

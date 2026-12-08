import { pendingStabilizations, type Project } from '@trimo/core'
import {
  analyzeStabilization,
  stabilizationStore,
} from '@/editor/stabilize/stabilize-store'

export const pendingCount = (project: Project) =>
  pendingStabilizations(project, stabilizationStore.state).length

export const waitForStabilization = (project: Project, run: () => void) => {
  pendingStabilizations(project, stabilizationStore.state).forEach((target) =>
    analyzeStabilization(target.asset.id)
  )
  if (pendingCount(project) === 0) {
    run()
    return undefined
  }
  const subscription = stabilizationStore.subscribe((state) => {
    if (pendingStabilizations(project, state).length > 0) return
    subscription.unsubscribe()
    run()
  })
  return () => subscription.unsubscribe()
}

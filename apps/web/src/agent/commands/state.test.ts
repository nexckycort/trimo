import { describe, expect, it } from 'bun:test'
import { createStateSnapshot, routeForPath } from './model'

describe('agent state', () => {
  it('maps editor and project routes', () => {
    expect(routeForPath('/')).toBe('projects')
    expect(routeForPath('/editor/project-1')).toBe('editor')
    expect(routeForPath('/settings')).toBe('other')
  })

  it('creates an empty summary snapshot', () => {
    expect(
      createStateSnapshot({
        project: null,
        mediaFiles: { originals: {}, proxies: {}, missing: {} },
        pendingProxies: new Set(),
        revision: 2,
        playheadUs: 0,
        playing: false,
        selection: null,
        canUndo: false,
        canRedo: false,
        proxiesPending: 0,
        stabilizationPending: 0,
        exporting: false,
        route: 'projects',
        tabVisible: true,
        gpu: true,
        detail: 'summary',
      })
    ).toMatchObject({
      revision: 2,
      project: null,
      jobs: { exporting: false },
      view: { route: 'projects', gpu: true },
    })
  })
})

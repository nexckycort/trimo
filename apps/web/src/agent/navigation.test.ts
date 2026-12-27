import { beforeEach, describe, expect, it } from 'bun:test'
import { bindNavigation, navigateToEditor } from './navigation'

let opened: string[]

beforeEach(() => {
  opened = []
})

describe('agent navigation', () => {
  it('opens a project using the bound router', () => {
    const unbind = bindNavigation({
      openEditor: (projectId) => {
        opened.push(projectId)
      },
    })
    void navigateToEditor('project-1')
    expect(opened).toEqual(['project-1'])
    unbind()
  })

  it('does not let an older cleanup clear a newer router binding', () => {
    const unbindOld = bindNavigation({
      openEditor: () => {
        opened.push('old')
      },
    })
    bindNavigation({
      openEditor: () => {
        opened.push('new')
      },
    })
    unbindOld()
    void navigateToEditor('project-2')
    expect(opened).toEqual(['new'])
  })
})

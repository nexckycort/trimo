import { beforeEach, describe, expect, it } from 'bun:test'
import { bindNavigation, navigateHome, navigateToEditor } from './navigation'

let opened: string[]

beforeEach(() => {
  opened = []
})

describe('agent navigation', () => {
  it('routes to a project or home using the bound router callbacks', () => {
    const unbind = bindNavigation({
      openEditor: (projectId) => {
        opened.push(projectId)
      },
      openHome: () => {
        opened.push('home')
      },
    })
    void navigateToEditor('project-1')
    void navigateHome()
    expect(opened).toEqual(['project-1', 'home'])
    unbind()
  })

  it('does not let an older cleanup clear a newer router binding', () => {
    const unbindOld = bindNavigation({
      openEditor: () => {
        opened.push('old')
      },
      openHome: () => {
        opened.push('old-home')
      },
    })
    bindNavigation({
      openEditor: () => {
        opened.push('new')
      },
      openHome: () => {
        opened.push('new-home')
      },
    })
    unbindOld()
    void navigateHome()
    expect(opened).toEqual(['new-home'])
  })
})

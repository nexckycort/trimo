import { describe, expect, it } from 'bun:test'
import { READ_AGENT_ACCESS, accessError, requiredAccess } from './access.ts'

describe('requiredAccess', () => {
  it('lets a read-only agent inspect the timeline', () => {
    expect(requiredAccess('iteration.inspect_layout')).toBe('read')
    expect(requiredAccess('iteration.compare_revisions')).toBe('read')
    expect(accessError('iteration.get_feedback', READ_AGENT_ACCESS)).toBe(
      undefined
    )
  })

  it('requires edit access to write feedback', () => {
    expect(accessError('iteration.add_feedback', READ_AGENT_ACCESS)?.code).toBe(
      'permission_denied'
    )
  })
})

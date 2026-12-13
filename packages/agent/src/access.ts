import { Schema } from 'effect'
import { AgentError } from './errors.ts'

export const AgentAccess = Schema.Struct({
  edit: Schema.Boolean,
  export: Schema.Boolean,
})
export type AgentAccess = typeof AgentAccess.Type

export const READ_AGENT_ACCESS: AgentAccess = { edit: false, export: false }
export const FULL_AGENT_ACCESS: AgentAccess = { edit: true, export: true }

export const requiredAccess = (command: string) => {
  switch (command) {
    case 'state.get':
    case 'capabilities.get':
    case 'projects.list':
    case 'ready.wait':
    case 'frame.capture':
    case 'media.analyze':
    case 'checkpoints.list':
    case 'iteration.inspect_motion':
    case 'iteration.contact_sheet':
    case 'iteration.inspect_colors':
    case 'iteration.detect_black_frames':
    case 'iteration.inspect_keyframes':
    case 'iteration.inspect_layout':
    case 'iteration.validate_project':
    case 'iteration.inspect_audio':
    case 'iteration.detect_beats':
    case 'iteration.compare_revisions':
    case 'iteration.get_feedback':
      return 'read'
    case 'export.run':
      return 'export'
    default:
      return 'edit'
  }
}

export const accessError = (command: string, access: AgentAccess) => {
  const permission = requiredAccess(command)
  if (permission !== 'read' && !access[permission])
    return new AgentError(
      'permission_denied',
      `Agent ${permission} access is required`
    )
  return undefined
}

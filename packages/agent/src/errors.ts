export const ERROR_CODES = [
  'not_connected',
  'permission_denied',
  'requires_editor',
  'editor_disconnected',
  'unsupported_by_editor',
  'unsupported_command',
  'bad_request',
  'no_project',
  'not_found',
  'duplicate_id',
  'invalid',
  'stale_state',
  'project_changed',
  'open_failed',
  'file_not_found',
  'file_exists',
  'unsupported_media',
  'busy',
  'unsupported_export',
  'export_failed',
  'job_failed',
  'preview_unavailable',
  'tab_hidden',
  'timeout',
  'cancelled',
  'internal',
] as const

export type ErrorCode = (typeof ERROR_CODES)[number]

export class AgentError extends Error {
  readonly code: ErrorCode
  readonly hint: string | undefined

  constructor(code: ErrorCode, message: string, hint?: string) {
    super(message)
    this.code = code
    this.hint = hint
  }
}

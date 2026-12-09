export const COMMANDS = [
  'state.get',
  'capabilities.get',
  'edit.apply',
  'edit.undo',
  'edit.redo',
  'transport.set',
  'projects.list',
  'projects.create',
  'projects.open',
  'media.import',
  'media.ready',
  'jobs.wait',
  'export.run',
  'frame.render',
] as const

export type Command = (typeof COMMANDS)[number]

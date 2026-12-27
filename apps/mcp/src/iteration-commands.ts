const aliases: Record<string, string> = {
  'project inspect': 'get_state',
  frame: 'preview_frame',
  analyze: 'analyze_media',
  motion: 'inspect_motion',
  contact: 'contact_sheet',
  'audio peaks': 'inspect_audio',
  'audio beats': 'detect_beats',
  'timeline validate': 'validate_project',
  'timeline keyframes': 'inspect_keyframes',
  'timeline layout': 'inspect_layout',
  'feedback list': 'get_feedback',
  'feedback add': 'add_feedback',
  'feedback resolve': 'resolve_feedback',
  'render-range': 'render_range',
  preview: 'preview_range',
  diff: 'compare_revisions',
  'checkpoint save': 'save_checkpoint',
  'checkpoint list': 'list_checkpoints',
  'checkpoint restore': 'restore_checkpoint',
  'checkpoint delete': 'delete_checkpoint',
  colors: 'inspect_colors',
  'black-frames': 'detect_black_frames',
}
const commands = new Set([
  'call',
  'batch',
  'shell',
  ...Object.keys(aliases).map((key) => key.split(' ')[0]),
])
export const isIterationCLI = (args: readonly string[]) =>
  commands.has(args[0] ?? '')
export function parseProjectCommand(args: readonly string[]) {
  const command: string[] = []
  let projectPath: string | undefined
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]!
    if (arg === '--project') {
      if (projectPath) throw new Error('Specify --project only once')
      const path = args[++index]
      if (!path || path.startsWith('--'))
        throw new Error('Missing value for --project')
      projectPath = path
      continue
    }
    if (arg === '--no-open') continue
    command.push(arg)
    if ((arg === '--json' || arg === '--editor-url') && index + 1 < args.length)
      command.push(args[++index]!)
  }
  if (command[0] !== 'inspect') return { command, projectPath }
  const path = command[1]?.startsWith('--') ? undefined : command[1]
  if (path && projectPath) throw new Error('Specify the project path only once')
  return {
    command: ['project', 'inspect', ...command.slice(path ? 2 : 1)],
    projectPath: projectPath ?? path,
  }
}

export function parseInvocation(args: readonly string[]) {
  const argv = [...args]
  let name: string | undefined
  if (argv[0] === 'call') {
    argv.shift()
    name = argv.shift()
  } else {
    const two = argv.slice(0, 2).join(' ')
    if (aliases[two]) {
      name = aliases[two]
      argv.splice(0, 2)
    } else {
      name = aliases[argv.shift() ?? '']
    }
  }
  if (!name)
    throw new Error(
      'Unknown command. Use trimo call TOOL --json OBJECT or trimo --help'
    )
  let input: Record<string, unknown> = {}
  let imageDir: string | undefined
  const map: Record<string, string> = {
    at: ['preview_frame', 'seek', 'add_feedback'].includes(name)
      ? 'timeUs'
      : 'atUs',
    from: 'startUs',
    to: 'endUs',
    width: 'maxSize',
    output: 'outputPath',
    asset: 'assetId',
  }
  while (argv.length) {
    const flag = argv.shift()!
    if (!flag.startsWith('--')) throw new Error(`Unexpected argument: ${flag}`)
    const value = argv.shift()
    if (value === undefined) throw new Error(`Missing value for ${flag}`)
    if (flag === '--json') {
      const v = JSON.parse(value)
      if (!v || typeof v !== 'object' || Array.isArray(v))
        throw new Error('--json needs an object')
      Object.assign(input, v)
      continue
    }
    if (['--editor-url'].includes(flag)) continue
    const key =
      map[flag.slice(2)] ??
      flag.slice(2).replace(/-([a-z])/g, (_, c) => c.toUpperCase())
    if (key === 'kinds') {
      input[key] = value.split(',').map((kind) => kind.trim())
      continue
    }
    if (key === 'assetId') {
      input[key] = value
      continue
    }
    if (key === 'imageDir') {
      imageDir = value
      continue
    }
    if (['--at', '--from', '--to'].includes(flag)) {
      input[key] = secondsOrExpression(value)
      continue
    }
    if (key.endsWith('Us')) {
      input[key] = /^-?\d+$/.test(value) ? Number(value) : value
      continue
    }
    if (
      [
        'frames',
        'maxSize',
        'fps',
        'resolution',
        'ifRevision',
        'steps',
        'count',
        'timeoutMs',
        'maxSizeMb',
        'gifFps',
        'gifWidth',
        'volume',
        'scale',
        'rotation',
        'speed',
        'noiseReduction',
        'filterIntensity',
        'effectIntensity',
        'intensity',
        'size',
        'sizeScale',
        'index',
        'toIndex',
        'start',
        'end',
        'order',
        'threshold',
        'x',
        'y',
        'silenceThresholdDbfs',
      ].includes(key) ||
      (key === 'track' && value !== 'main')
    ) {
      const n = Number(value)
      if (!Number.isFinite(n)) throw new Error(`Invalid number: ${value}`)
      input[key] = n
      continue
    }
    input[key] = value === 'true' ? true : value === 'false' ? false : value
  }
  if (name === 'get_state' && !input.detail) input.detail = 'summary'
  return { name, input, imageDir }
}

const secondsOrExpression = (value: string) => {
  if (!/^-?\d+(\.\d+)?$/.test(value)) return value
  const us = Math.round(Number(value) * 1e6)
  if (!Number.isSafeInteger(us) || us < 0)
    throw new Error(`Invalid time: ${value}`)
  return us
}

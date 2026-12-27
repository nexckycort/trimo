import { expect, test } from 'bun:test'
import {
  isIterationCLI,
  parseInvocation,
  parseProjectCommand,
} from './iteration-commands.ts'

test('parses the documented command aliases and time flags', () => {
  expect(parseInvocation(['project', 'inspect'])).toEqual({
    name: 'get_state',
    input: { detail: 'summary' },
    imageDir: undefined,
  })
  expect(parseInvocation(['frame', '--at', '4.5', '--width', '480'])).toEqual({
    name: 'preview_frame',
    input: { timeUs: 4_500_000, maxSize: 480 },
    imageDir: undefined,
  })
  expect(
    parseInvocation(['motion', '--from', '4', '--to', '6', '--frames', '8'])
  ).toEqual({
    name: 'inspect_motion',
    input: { startUs: 4_000_000, endUs: 6_000_000, frames: 8 },
    imageDir: undefined,
  })
  expect(
    parseInvocation([
      'render-range',
      '--from',
      '4',
      '--to',
      '6s',
      '--output',
      'a.mp4',
    ])
  ).toEqual({
    name: 'render_range',
    input: { startUs: 4_000_000, endUs: '6s', outputPath: 'a.mp4' },
    imageDir: undefined,
  })
  expect(
    parseInvocation(['checkpoint', 'save', '--json', '{"name":"v1"}'])
  ).toEqual({
    name: 'save_checkpoint',
    input: { name: 'v1' },
    imageDir: undefined,
  })
})

test('parses an analyze request with kinds and silence settings', () => {
  expect(
    parseInvocation([
      'analyze',
      '--asset',
      'a1',
      '--kinds',
      'silences, loudness',
      '--silence-threshold-dbfs',
      '-38',
      '--min-silence-us',
      '0.4s',
      '--whole-asset',
      'true',
    ])
  ).toEqual({
    name: 'analyze_media',
    input: {
      assetId: 'a1',
      kinds: ['silences', 'loudness'],
      silenceThresholdDbfs: -38,
      minSilenceUs: '0.4s',
      wholeAsset: true,
    },
    imageDir: undefined,
  })
})

test('rejects invalid times and missing flag values', () => {
  expect(() => parseInvocation(['frame', '--at', '-1'])).toThrow('Invalid time')
  expect(() => parseInvocation(['frame', '--at'])).toThrow('Missing value')
  expect(() => parseInvocation(['nope'])).toThrow('Unknown command')
})

test('recognizes only iteration commands as CLI invocations', () => {
  expect(isIterationCLI(['shell'])).toBe(true)
  expect(isIterationCLI(['batch', 'requests.json'])).toBe(true)
  expect(isIterationCLI(['fframes', './video'])).toBe(false)
  expect(isIterationCLI(['render', 'project.trimo'])).toBe(false)
  expect(isIterationCLI(['mcp'])).toBe(false)
  expect(isIterationCLI([])).toBe(false)
})
test('maps --at to the time field each tool expects', () => {
  expect(parseInvocation(['frame', '--at', '375f']).input).toEqual({
    timeUs: '375f',
  })
  expect(parseInvocation(['call', 'split_clip', '--at', '1.5']).input).toEqual({
    atUs: 1_500_000,
  })
})

test('routes --project as a global option before or after a command', () => {
  for (const args of [
    ['--project', 'local.trimo', 'project', 'inspect'],
    ['project', 'inspect', '--project', 'local.trimo'],
    ['inspect', 'local.trimo'],
  ]) {
    const invocation = parseProjectCommand(args)
    expect(invocation.projectPath).toBe('local.trimo')
    expect(parseInvocation(invocation.command).input).toEqual({
      detail: 'summary',
    })
  }
  expect(parseProjectCommand(['shell', '--project', 'project.json'])).toEqual({
    command: ['shell'],
    projectPath: 'project.json',
  })
  expect(
    parseProjectCommand(['--project', 'project.json', 'batch', 'requests.json'])
  ).toEqual({
    command: ['batch', 'requests.json'],
    projectPath: 'project.json',
  })
})

test('rejects missing and duplicate project paths and preserves flag values', () => {
  expect(() =>
    parseProjectCommand(['project', 'inspect', '--project'])
  ).toThrow('Missing value for --project')
  expect(() => parseProjectCommand(['--project', 'a', 'inspect', 'b'])).toThrow(
    'Specify the project path only once'
  )
  expect(() =>
    parseProjectCommand(['--project', 'a', 'shell', '--project', 'b'])
  ).toThrow('Specify --project only once')
  expect(
    parseProjectCommand([
      'call',
      'open_project_file',
      '--json',
      '{"path":"--project"}',
    ]).projectPath
  ).toBeUndefined()
})

test('parses integer microseconds and numeric options without changing aliases or asset IDs', () => {
  expect(
    parseInvocation([
      'analyze',
      '--min-silence-us',
      '400000',
      '--asset',
      'false',
    ]).input
  ).toEqual({ minSilenceUs: 400000, assetId: 'false' })
  expect(parseInvocation(['call', 'undo', '--steps', '2']).input).toEqual({
    steps: 2,
  })
  expect(parseInvocation(['call', 'seek', '--time-us', '2.5s']).input).toEqual({
    timeUs: '2.5s',
  })
})

test('keeps the main track name and accepts numbered tracks', () => {
  expect(
    parseInvocation(['call', 'set_track_muted', '--track', 'main']).input
  ).toEqual({ track: 'main' })
  expect(
    parseInvocation(['call', 'set_track_muted', '--track', '2']).input
  ).toEqual({ track: 2 })
})

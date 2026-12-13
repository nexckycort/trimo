import { constants } from 'node:fs'
import { access, stat } from 'node:fs/promises'
import { basename, extname, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { AgentExportSettings, mediaMimeType, mediaKind } from '@trimo/agent'
import { Schema } from 'effect'

export const renderHelp =
  'trimo render --browser PATH --web-dist DIRECTORY --output FILE [options] <project.trimo | media files...>\n' +
  'Options: --resolution 480|720|1080|2160, --fps N, --codec h264|hevc, --quality smaller|recommended|higher, --audio-only, --overwrite, --timeout-seconds N\n' +
  'Set TRIMO_CHROMIUM_PATH and TRIMO_WEB_DIST to provide default paths.\n'

export const parseRenderConfig = async (args: string[]) => {
  const parsed = parseArgs({
    args,
    allowPositionals: true,
    options: {
      browser: { type: 'string' },
      'web-dist': { type: 'string' },
      output: { type: 'string', short: 'o' },
      resolution: { type: 'string' },
      fps: { type: 'string' },
      codec: { type: 'string' },
      quality: { type: 'string' },
      'audio-only': { type: 'boolean' },
      overwrite: { type: 'boolean' },
      'timeout-seconds': { type: 'string' },
    },
  })
  const browser = resolve(
    required(
      parsed.values.browser ?? process.env.TRIMO_CHROMIUM_PATH,
      '--browser'
    )
  )
  const dist = resolve(
    required(
      parsed.values['web-dist'] ?? process.env.TRIMO_WEB_DIST,
      '--web-dist'
    )
  )
  const output = resolve(required(parsed.values.output, '--output'))
  const timeoutSeconds = Number(parsed.values['timeout-seconds'] ?? 1800)
  const values = parsed.values
  const decoded = Schema.decodeUnknownResult(AgentExportSettings)({
    ...(values.resolution !== undefined && {
      resolution: Number(values.resolution),
    }),
    ...(values.fps !== undefined && { fps: Number(values.fps) }),
    ...(values.codec !== undefined && { codec: values.codec }),
    ...(values.quality !== undefined && { quality: values.quality }),
    ...(values['audio-only'] && { audioOnly: true }),
  })
  if (decoded._tag === 'Failure')
    throw new Error('Invalid export settings. Run trimo render --help.')
  if (
    !Number.isInteger(timeoutSeconds) ||
    timeoutSeconds < 1 ||
    timeoutSeconds > 86_400
  )
    throw new Error('--timeout-seconds must be between 1 and 86400')
  const files = parsed.positionals.map((file) => resolve(file))
  if (files.length < 1 || files.length > 50)
    throw new Error('Supply one project archive or up to 50 media files')
  const archive = files.some((file) => extname(file).toLowerCase() === '.trimo')
  if (archive && files.length !== 1)
    throw new Error('A project archive must be the only input')
  if (files.includes(output))
    throw new Error('The output must be a different path from each input')
  const outputExtension = extname(output).toLowerCase()
  if (
    outputExtension !== '.mp4' &&
    !(decoded.success.audioOnly && outputExtension === '.m4a')
  )
    throw new Error('Use an .mp4 output, or .m4a for an AAC audio-only export')
  await access(browser, constants.X_OK).catch(() => {
    throw new Error(`Chromium is not executable: ${browser}`)
  })
  await access(resolve(dist, 'render.html'), constants.R_OK).catch(() => {
    throw new Error(
      `No Trimo renderer was found in ${dist}. Build apps/web and supply its dist directory.`
    )
  })
  const inputs = await Promise.all(
    files.map(async (path) => {
      const source = await stat(path).catch(() => null)
      if (!source?.isFile()) throw new Error(`Input is not a file: ${path}`)
      const extension = extname(path).slice(1).toLowerCase()
      if (!archive && !mediaKind(extension))
        throw new Error(`Unsupported input file type: ${path}`)
      return {
        path,
        name: basename(path),
        mime: archive ? 'application/octet-stream' : mediaMimeType(extension),
      }
    })
  )
  return {
    browser,
    dist,
    output,
    timeoutSeconds,
    archive,
    inputs,
    settings: decoded.success,
    overwrite: values.overwrite ?? false,
  }
}

const required = (value: string | undefined, name: string) => {
  if (!value) throw new Error(`Supply ${name}. Run trimo render --help.`)
  return value
}

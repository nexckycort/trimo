import { spawn } from 'node:child_process'
import { stat } from 'node:fs/promises'
import { resolve } from 'node:path'

export async function runFFramesCLI(args: readonly string[]) {
  const [binary, command, ...flags] = args
  if (
    !binary ||
    !command ||
    ![
      'render',
      'strip',
      'inspect',
      'preview',
      'frame',
      'timeline',
      'audio',
      'help',
      '--help',
    ].includes(command)
  )
    throw new Error(
      'Usage: trimo fframes /path/to/trusted/video-binary <render|strip|inspect|preview|frame|timeline|audio> [FFrames flags]'
    )
  const executable = resolve(binary)
  if (!(await stat(executable)).isFile())
    throw new Error('Expected a compiled FFrames project executable')
  return new Promise<number>((complete, reject) => {
    const child = spawn(executable, [command, ...flags], {
      stdio: 'inherit',
      shell: false,
    })
    const cancel = () => child.kill('SIGTERM')
    process.once('SIGINT', cancel)
    process.once('SIGTERM', cancel)
    const clean = () => {
      process.removeListener('SIGINT', cancel)
      process.removeListener('SIGTERM', cancel)
    }
    child.once('error', (error) => {
      clean()
      reject(error)
    })
    child.once('exit', (code) => {
      clean()
      complete(code ?? 1)
    })
  })
}

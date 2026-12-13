import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import skill from '../skills/trimo-editing/SKILL.md' with { type: 'text' }

export const installSkill = async (args: string[]) => {
  const usage =
    'Usage: trimo skill install <codex|claude> [--directory SKILLS_ROOT]'
  if (args.includes('--help')) {
    process.stdout.write(`${usage}\n`)
    return
  }
  const options = parseArgs({
    args,
    allowPositionals: true,
    options: { directory: { type: 'string' } },
  })
  const [action, client] = options.positionals
  if (
    action !== 'install' ||
    options.positionals.length !== 2 ||
    (client !== 'codex' && client !== 'claude')
  )
    throw new Error(usage)
  const root =
    options.values.directory ??
    join(homedir(), client === 'codex' ? '.agents' : '.claude', 'skills')
  const directory = resolve(root, 'trimo-editing')
  const target = join(directory, 'SKILL.md')
  await mkdir(directory, { recursive: true })
  try {
    await writeFile(target, skill, { flag: 'wx' })
  } catch (error) {
    if (
      !(
        error &&
        typeof error === 'object' &&
        'code' in error &&
        error.code === 'EEXIST'
      )
    )
      throw error
    if ((await readFile(target, 'utf8')) !== skill)
      throw new Error(`A different skill already exists at ${target}`, {
        cause: error,
      })
  }
  process.stdout.write(`Trimo editing skill installed at ${target}\n`)
}

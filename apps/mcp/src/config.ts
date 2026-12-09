export type Config = {
  editorUrl: string
  open: boolean
  allowOrigins: string[]
  version: boolean
  help: boolean
}
export const parseConfig = (
  args: readonly string[],
  env: NodeJS.ProcessEnv = process.env
): Config => {
  const editor = args.indexOf('--editor-url')
  return {
    editorUrl:
      editor >= 0
        ? (args[editor + 1] ??
          env.TRIMO_EDITOR_URL ??
          'https://trimo-editor.nyv.app')
        : (env.TRIMO_EDITOR_URL ?? 'https://trimo-editor.nyv.app'),
    open: !args.includes('--no-open') && env.TRIMO_MCP_OPEN !== '0',
    allowOrigins: (env.TRIMO_MCP_ALLOW_ORIGIN ?? '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean),
    version: args.includes('--version'),
    help: args.includes('--help'),
  }
}

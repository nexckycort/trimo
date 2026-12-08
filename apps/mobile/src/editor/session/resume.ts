export const launchPath = (
  path: string,
  editing: { id: string; fromTemplate: boolean } | null
) =>
  editing !== null && /^([a-z][a-z0-9+.-]*:)?\/*$/i.test(path)
    ? `/${editing.fromTemplate ? 'template-editor' : 'editor'}/${editing.id}`
    : path

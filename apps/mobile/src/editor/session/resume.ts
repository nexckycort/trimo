export const launchPath = (path: string, editingProjectId: string | null) =>
  editingProjectId !== null && /^([a-z][a-z0-9+.-]*:)?\/*$/i.test(path)
    ? `/editor/${editingProjectId}`
    : path

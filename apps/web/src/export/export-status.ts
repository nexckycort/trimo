const activeExports = new Set<symbol>()

export const beginExport = () => {
  const id = Symbol()
  activeExports.add(id)
  return () => activeExports.delete(id)
}

export const isExporting = () => activeExports.size > 0

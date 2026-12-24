export const survivingTheRouterDecode = (uri: string) => encodeURIComponent(uri)

export const importRoute = (uri: string) => ({
  pathname: '/import' as const,
  params: { uri: survivingTheRouterDecode(uri) },
})

export const importPath = (uri: string) =>
  `/import?uri=${encodeURIComponent(survivingTheRouterDecode(uri))}`

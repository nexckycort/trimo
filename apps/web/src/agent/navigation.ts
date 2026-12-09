export type AgentNavigation = {
  openEditor: (projectId: string) => void | Promise<void>
  openHome: () => void | Promise<void>
}

let navigation: AgentNavigation | undefined

export const bindNavigation = (next: AgentNavigation) => {
  navigation = next
  return () => {
    if (navigation === next) navigation = undefined
  }
}

export const navigateToEditor = (projectId: string) => {
  if (!navigation) throw new Error('Agent navigation is not bound')
  return navigation.openEditor(projectId)
}

export const navigateHome = () => {
  if (!navigation) throw new Error('Agent navigation is not bound')
  return navigation.openHome()
}

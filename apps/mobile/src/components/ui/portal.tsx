import {
  createContext,
  Fragment,
  type ReactNode,
  use,
  useId,
  useLayoutEffect,
  useState,
} from 'react'
import { StyleSheet, View } from 'react-native'

type PortalActions = {
  mount: (key: string, node: ReactNode) => void
  unmount: (key: string) => void
}

const PortalContext = createContext<PortalActions | null>(null)

export function PortalProvider({ children }: { children: ReactNode }) {
  const [portals, setPortals] = useState<ReadonlyMap<string, ReactNode>>(
    () => new Map()
  )
  const actions = {
    mount: (key: string, node: ReactNode) =>
      setPortals((current) => new Map(current).set(key, node)),
    unmount: (key: string) =>
      setPortals((current) => {
        const next = new Map(current)
        next.delete(key)
        return next
      }),
  }
  const covered = portals.size > 0
  return (
    <PortalContext value={actions}>
      <View
        style={styles.root}
        accessibilityElementsHidden={covered}
        importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}
      >
        {children}
      </View>
      {Array.from(portals, ([key, node]) => (
        <Fragment key={key}>{node}</Fragment>
      ))}
    </PortalContext>
  )
}

export function Portal({ children }: { children: ReactNode }) {
  const portal = use(PortalContext)
  if (!portal) throw new Error('Portal must be rendered inside PortalProvider')
  const { mount, unmount } = portal
  const key = useId()
  useLayoutEffect(() => mount(key, children), [mount, key, children])
  useLayoutEffect(() => () => unmount(key), [unmount, key])
  return null
}

const styles = StyleSheet.create({ root: { flex: 1 } })

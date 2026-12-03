import type { Asset } from '@trimo/core'
import { File, Paths } from 'expo-file-system'
import { TrimoEngine } from 'trimo-engine'
import { create } from 'zustand'

type ProxyState = {
  uris: Record<string, string>
  progress: Record<string, number>
}

export const useProxies = create<ProxyState>()(() => ({
  uris: {},
  progress: {},
}))

const queue: Asset[] = []
let running = false

export const ensureProxies = (assets: Iterable<Asset>) => {
  const state = useProxies.getState()
  const pending = [...assets].filter(
    (asset) =>
      asset.kind === 'video' &&
      !(asset.id in state.uris) &&
      !queue.some((queued) => queued.id === asset.id)
  )
  const ready = Object.fromEntries(
    pending.flatMap((asset) => {
      const file = new File(Paths.document, 'proxies', `${asset.id}.mp4`)
      return file.exists && file.size > 0 ? [[asset.id, file.uri]] : []
    })
  )
  useProxies.setState({ uris: { ...state.uris, ...ready } })
  queue.push(...pending.filter((asset) => !(asset.id in ready)))
  void drain()
}

const drain = async () => {
  if (running) return
  const asset = queue[0]
  if (!asset) return
  running = true
  const uri = await TrimoEngine.createProxy(asset.uri, asset.id).catch(
    () => null
  )
  queue.shift()
  running = false
  if (uri)
    useProxies.setState((state) => ({
      uris: { ...state.uris, [asset.id]: uri },
      progress: omit(state.progress, asset.id),
    }))
  void drain()
}

TrimoEngine.addListener('onProxyProgress', (event) =>
  useProxies.setState((state) => ({
    progress: { ...state.progress, [event.assetId]: event.progress },
  }))
)

const omit = (record: Record<string, number>, key: string) =>
  Object.fromEntries(Object.entries(record).filter(([id]) => id !== key))

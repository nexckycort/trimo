import {
  TRANSFER_ATTEMPTS,
  TRANSFER_ORIGIN_PATTERNS,
  formatTransferCode,
  transferSecret,
  transferToken,
} from '@trimo/core'
import { themes } from '@trimo/theme'
import { getRandomBytesAsync } from 'expo-crypto'
import { useKeepAwake } from 'expo-keep-awake'
import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react'
import { AppState, Platform } from 'react-native'
import { TrimoTransfer } from 'trimo-transfer'
import { ensureProxies } from '@/editor/proxy-store'
import { strings } from '@/i18n/strings'
import { loadProject } from '@/lib/project-storage'
import {
  createTransferDependencies,
  removeTransferStaging,
} from './transfer-deps'
import {
  createTransferHost,
  type TransferHostEvent,
  type TransferHostDependencies,
} from './transfer-host'
import { transferPage } from './transfer-page'
import {
  createTransferProgressStore,
  initialTransferState,
  reduceTransferState,
  TRANSFER_HINT_DELAY_MS,
  shouldShowTransferHint,
  transferProgressId,
  type TransferProgress,
} from './transfer-state'

export const useTransferServer = (projectId?: string) => {
  useKeepAwake()
  const [state, dispatch] = useReducer(
    reduceTransferState,
    initialTransferState
  )
  const stateRef = useRef(state)
  const mounted = useRef(false)
  const wasBackgrounded = useRef(false)
  const imports = useRef(new Set<string>())
  const transfers = useRef(
    new Map<
      string,
      | { kind: 'incoming'; name: string; manifest: string }
      | { kind: 'upload'; name: string; bytes: number }
    >()
  )
  const progress = useMemo(() => createTransferProgressStore(), [])
  const hostRef = useRef<ReturnType<typeof createTransferHost> | null>(null)

  useEffect(() => {
    stateRef.current = state
  }, [state])

  const receiveProject = useCallback(async (id: string) => {
    const loaded = await loadProject(id)
    if (!mounted.current) return
    if (loaded._tag !== 'Ok') {
      dispatch({ _tag: 'TransferFailed', result: 'Failed' })
      return
    }
    const assets = Object.values(loaded.project.assets)
    ensureProxies(loaded.project)
    dispatch({
      _tag: 'Received',
      projectId: id,
      name: loaded.project.name,
      assetIds: assets
        .filter((asset) => asset.kind === 'video')
        .map((asset) => asset.id),
    })
  }, [])

  const onHostEvent = useCallback(
    (event: TransferHostEvent) => {
      if (event._tag === 'IncomingAccepted') {
        transfers.current.set(event.id, {
          kind: 'incoming',
          name: event.manifest.name,
          manifest: JSON.stringify(event.manifest),
        })
        progress.begin(
          `incoming/${event.id}`,
          {
            direction: 'upload',
            name: event.manifest.name,
            bytes: 0,
            total: event.manifest.files.reduce(
              (sum, file) => sum + file.bytes,
              0
            ),
          },
          event.received
        )
      }
      if (event._tag === 'UploadAccepted') {
        transfers.current.set(event.id, {
          kind: 'upload',
          name: event.name,
          bytes: event.bytes,
        })
        progress.begin(
          `upload/${event.id}.trimo`,
          {
            direction: 'upload',
            name: event.name,
            bytes: event.received,
            total: event.bytes,
          },
          { archive: event.received }
        )
      }
      if (event._tag === 'Importing') imports.current.add(event.id)
      if (event._tag === 'Done') {
        imports.current.delete(event.id)
        transfers.current.delete(event.id)
      }
      if (event._tag === 'OfferReady')
        progress.begin('offer', {
          direction: 'download',
          name: event.manifest.name,
          bytes: 0,
          total: event.manifest.files.reduce(
            (sum, file) => sum + file.bytes,
            0
          ),
        })
      dispatch({ _tag: 'Host', event })
      if (
        event._tag === 'Done' &&
        event.result === 'Ok' &&
        event.projectId &&
        mounted.current
      )
        void receiveProject(event.projectId)
      if (
        event._tag === 'Done' &&
        !mounted.current &&
        imports.current.size === 0
      )
        removeTransferStaging()
    },
    [progress, receiveProject]
  )

  const getHost = useCallback(() => {
    if (hostRef.current) return hostRef.current
    const dependencies: TransferHostDependencies =
      createTransferDependencies(onHostEvent)
    hostRef.current = createTransferHost(dependencies)
    return hostRef.current
  }, [onHostEvent])

  const start = useCallback(
    async (reconnecting = false) => {
      if (reconnecting) dispatch({ _tag: 'Restarting' })
      try {
        await TrimoTransfer.stop()
        progress.clear()
        const [tokenBytes, secretBytes] = await Promise.all([
          getRandomBytesAsync(32),
          getRandomBytesAsync(4),
        ])
        const token = transferToken(tokenBytes)
        const secret = transferSecret(secretBytes)
        const address = await TrimoTransfer.start({
          token,
          secret,
          attempts: TRANSFER_ATTEMPTS,
          page: transferPage({
            strings: strings.transfer,
            colors: themes.dark,
          }),
          originPatterns: [...TRANSFER_ORIGIN_PATTERNS],
        })
        if (!mounted.current) {
          await TrimoTransfer.stop()
          return
        }
        const host = getHost()
        dispatch({
          _tag: 'Ready',
          code: formatTransferCode({
            host: address.host,
            port: address.port,
            secret,
          }),
          url: `http://${address.host}:${address.port}`,
          reconnecting,
        })
        if (projectId) await host.prepareOffer(projectId)
        for (const transfer of transfers.current.values()) {
          if (transfer.kind === 'incoming') {
            void host.handle('incoming', transfer.manifest)
            continue
          }
          void host.handle(
            'upload',
            JSON.stringify({ name: transfer.name, bytes: transfer.bytes })
          )
        }
      } catch (error) {
        if (errorCode(error) === 'NoNetwork') dispatch({ _tag: 'NoNetwork' })
        else if (errorCode(error) === 'Unsupported')
          dispatch({ _tag: 'Unsupported' })
        else dispatch({ _tag: 'TransferFailed', result: 'Failed' })
      }
    },
    [getHost, progress, projectId]
  )

  useEffect(() => {
    mounted.current = true
    const requests = TrimoTransfer.addListener('onRequest', (event) => {
      void getHost()
        .handle(event.name, event.body)
        .then((response) =>
          TrimoTransfer.respond(event.id, response.status, response.body)
        )
        .catch(() => TrimoTransfer.respond(event.id, 500, '{"error":"failed"}'))
    })
    const progressEvents = TrimoTransfer.addListener('onProgress', (event) => {
      const id = transferProgressId(event.key)
      const activity =
        stateRef.current._tag === 'Ready' ? stateRef.current.activity : null
      const name =
        activity?._tag === 'Transferring' && activity.id === id
          ? activity.name
          : id === 'offer'
            ? stateRef.current._tag === 'Ready'
              ? (stateRef.current.offer ?? '')
              : ''
            : ''
      const fallback: TransferProgress = {
        direction: event.direction,
        name,
        bytes: 0,
        total: event.total,
      }
      const result = progress.update(event, fallback)
      if (activity?._tag !== 'Transferring' || activity.id !== result.id)
        dispatch({
          _tag: 'TransferStarted',
          id: result.id,
          direction: result.progress.direction,
          name: result.progress.name,
          total: result.progress.total,
        })
      if (
        event.direction === 'download' &&
        event.done &&
        result.progress.bytes >= result.progress.total
      )
        dispatch({
          _tag: 'TransferFinished',
          name: result.progress.name,
        })
    })
    const locked = TrimoTransfer.addListener('onLocked', () =>
      dispatch({ _tag: 'Locked' })
    )
    const activeImports = imports.current
    const appState = AppState.addEventListener('change', (next) => {
      if (Platform.OS !== 'ios') return
      if (next === 'background') wasBackgrounded.current = true
      if (next !== 'active' || !wasBackgrounded.current) return
      wasBackgrounded.current = false
      void start(true)
    })
    void start()
    return () => {
      mounted.current = false
      requests.remove()
      progressEvents.remove()
      locked.remove()
      appState.remove()
      void TrimoTransfer.stop().finally(() => {
        if (activeImports.size === 0) removeTransferStaging()
      })
      progress.clear()
    }
  }, [getHost, progress, start])

  useEffect(() => {
    if (
      state._tag !== 'Ready' ||
      state.activity._tag !== 'Idle' ||
      state.networkHint
    )
      return undefined
    const timeout = setTimeout(() => {
      if (shouldShowTransferHint(stateRef.current, TRANSFER_HINT_DELAY_MS))
        dispatch({ _tag: 'Hint' })
    }, TRANSFER_HINT_DELAY_MS)
    return () => clearTimeout(timeout)
  }, [state])

  return {
    state,
    progress,
    restart: () => void start(true),
  }
}

const errorCode = (error: unknown) =>
  typeof error === 'object' && error !== null && 'code' in error
    ? error.code
    : null

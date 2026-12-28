import type { Asset, PlacedClip } from '@trimo/core'
import { useEffect, useRef } from 'react'
import {
  type SharedValue,
  useAnimatedReaction,
  useSharedValue,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { TrimoEngine } from 'trimo-engine'
import { thumbnailJobs } from '@/lib/job-queue'
import { useProxies } from '../proxy-store'
import {
  type AssetThumbnails,
  decodeInBatches,
  disposeLater,
  THUMB_SIZE,
} from '../use-thumbnails'
import { pxToUs } from './geometry'
import {
  detailRanges,
  detailStepUs,
  loadDetailImages,
} from './thumbnail-detail'

export type ThumbnailDetail = AssetThumbnails & { startUs: number }

const SETTLE_MS = 250

type DetailState = {
  clips: readonly PlacedClip[]
  assets: Record<string, Asset>
  loaded: Record<string, ThumbnailDetail>
  request: number
  timer: ReturnType<typeof setTimeout> | undefined
}

export const useThumbnailDetail = (input: {
  clips: readonly PlacedClip[]
  assets: Record<string, Asset>
  size: SharedValue<{ width: number; height: number }>
  playheadUs: SharedValue<number>
  pxPerSecond: SharedValue<number>
  zooming: SharedValue<boolean>
}) => {
  const detail = useSharedValue<Record<string, ThumbnailDetail>>({})
  const size = input.size
  const playheadUs = input.playheadUs
  const pxPerSecond = input.pxPerSecond
  const zooming = input.zooming
  const state = useRef<DetailState>({
    clips: input.clips,
    assets: input.assets,
    loaded: {},
    request: 0,
    timer: undefined,
  })

  useEffect(() => {
    state.current.clips = input.clips
    state.current.assets = input.assets
  }, [input.clips, input.assets])

  useEffect(() => {
    const current = state.current
    return () => {
      clearTimeout(current.timer)
      current.request++
      disposeLater(Object.values(current.loaded))
      current.loaded = {}
    }
  }, [])

  const load = async (viewUs: number, scale: number, width: number) => {
    const current = state.current
    const stepUs = detailStepUs(scale)
    if (stepUs === null) return
    const request = current.request
    const ranges = detailRanges(
      current.clips,
      viewUs,
      pxToUs(width, scale),
      stepUs
    ).filter((range) => {
      const have = current.loaded[range.assetId]
      return (
        current.assets[range.assetId]?.kind === 'video' &&
        !(
          have?.stepUs === stepUs &&
          have.startUs <= range.startUs &&
          have.startUs + have.images.length * stepUs >=
            range.startUs + range.count * stepUs
        )
      )
    })
    const loadFrom = async (index: number): Promise<void> => {
      const range = ranges[index]
      if (!range || request !== current.request) return
      const asset = current.assets[range.assetId]!
      const images = await thumbnailJobs.run('preview', async () =>
        loadDetailImages(
          () => current.request === request,
          () =>
            TrimoEngine.generateThumbnails(
              useProxies.getState().uris[asset.id] ?? asset.uri,
              Array.from(
                { length: range.count },
                (_, step) => range.startUs + step * stepUs
              ),
              THUMB_SIZE
            ),
          decodeInBatches
        )
      )
      const next = { images, stepUs, startUs: range.startUs }
      if (request !== current.request || images.length < range.count)
        return disposeLater([next])
      const previous = current.loaded[asset.id]
      current.loaded = { ...current.loaded, [asset.id]: next }
      detail.set(current.loaded)
      if (previous) disposeLater([previous])
      return loadFrom(index + 1)
    }
    await loadFrom(0)
  }

  const cancel = () => {
    clearTimeout(state.current.timer)
    state.current.request++
  }

  const settle = (viewUs: number, scale: number, width: number) => {
    cancel()
    state.current.timer = setTimeout(
      () => void load(viewUs, scale, width).catch(() => undefined),
      SETTLE_MS
    )
  }

  useAnimatedReaction(
    () =>
      zooming.get() ||
      size.get().width === 0 ||
      detailStepUs(pxPerSecond.get()) === null
        ? -1
        : Math.round(
            playheadUs.get() / pxToUs(size.get().width / 2, pxPerSecond.get())
          ),
    (bucket, previous) => {
      if (bucket === previous) return
      if (bucket < 0) {
        if (previous !== null) scheduleOnRN(cancel)
        return
      }
      scheduleOnRN(
        settle,
        playheadUs.get(),
        pxPerSecond.get(),
        size.get().width
      )
    }
  )

  return detail
}

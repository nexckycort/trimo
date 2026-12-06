import { mediaAssets } from '@trimo/core'
import type { MediaWorker } from '@trimo/web-engine'
import { mediaStore } from '@/media/media-store'
import { timelineSources } from '@/media/preview-sources'
import { editorStore } from './editor-store'
import type { TimelineMedia } from './timeline/media'

export const editorMedia: TimelineMedia = {
  connect: () => {
    const channel = new MessageChannel()
    void mediaWorker().then((worker) => worker.connect(channel.port2))
    return channel.port1
  },
}

const loaded: { worker: Promise<MediaWorker> | null } = { worker: null }

const mediaWorker = () =>
  (loaded.worker ??= import('@trimo/web-engine').then((engine) => {
    const worker = engine.createMediaWorker()
    syncSources(worker)
    return worker
  }))

const syncSources = (worker: MediaWorker) => {
  const seen = { assets: {}, media: mediaStore.state }
  const sync = () => {
    const project = editorStore.state.history.present
    const media = mediaStore.state
    if (project.assets === seen.assets && media === seen.media) return
    seen.assets = project.assets
    seen.media = media
    worker.setSources(timelineSources(mediaAssets(project), media))
  }
  sync()
  editorStore.subscribe(sync)
  mediaStore.subscribe(sync)
}

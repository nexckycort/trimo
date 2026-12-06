import { mediaAssets } from '@trimo/core'
import type { MediaWorker } from '@trimo/web-engine'
import { mediaStore } from '@/media/media-store'
import { timelineSources } from '@/media/preview-sources'
import { editorStore } from './editor-store'
import type { TimelineMedia } from './timeline/media'

export const editorMedia: TimelineMedia = {
  connect: () => {
    const channel = new MessageChannel()
    const connection = { closed: false, dispose: () => {} }
    void import('@trimo/web-engine').then(({ createMediaWorker }) => {
      if (connection.closed) return
      const worker = createMediaWorker()
      worker.connect(channel.port2)
      const unsubscribe = syncSources(worker)
      connection.dispose = () => {
        unsubscribe()
        worker.dispose()
      }
    })
    return {
      port: channel.port1,
      close: () => {
        connection.closed = true
        connection.dispose()
      },
    }
  },
}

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
  const editor = editorStore.subscribe(sync)
  const media = mediaStore.subscribe(sync)
  return () => {
    editor.unsubscribe()
    media.unsubscribe()
  }
}

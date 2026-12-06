import { useSelector } from '@tanstack/react-store'
import {
  CAPTION_LAYOUT_IDS,
  CAPTION_STYLE_IDS,
  captionStyleOf,
  isCaption,
  removeCaptions,
  restyleCaptions,
} from '@trimo/core'
import { useEffect } from 'react'
import ClosedCaptionIcon from '~icons/material-symbols/closed-caption-outline'
import DeleteIcon from '~icons/material-symbols/delete-outline'
import DownloadIcon from '~icons/material-symbols/download'
import EditIcon from '~icons/material-symbols/edit-outline'
import UploadFileIcon from '~icons/material-symbols/upload-file-outline'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { strings } from '@/i18n/strings'
import { edit } from '../editor-store'
import { PanelField } from '../text/panel-field'
import { useToolState } from '../tools/tool-hooks'
import { openPanel } from '../tools/tool-store'
import { CAPTION_LINES_TOOL } from './caption-lines-panel'
import {
  cancelCaptions,
  captionsStore,
  checkModel,
  chooseCaptions,
  downloadModel,
  generateCaptions,
  importSubtitles,
  removeModel,
} from './captions-store'
import { CAPTION_LANGUAGES, WHISPER_DOWNLOAD_MB } from './whisper-protocol'

export function CaptionsPanel() {
  useEffect(() => {
    if (captionsStore.state.model === 'checking') void checkModel()
    return cancelCaptions
  }, [])
  return (
    <div className='flex flex-col gap-4'>
      <Settings />
      <ModelSection />
      <Actions />
      <p className='text-xs text-muted-foreground'>
        {strings.webCaptions.privacy}
      </p>
    </div>
  )
}

function Settings() {
  const language = useSelector(captionsStore, (state) => state.language)
  const layout = useSelector(captionsStore, (state) => state.layout)
  const chosen = useSelector(captionsStore, (state) => state.style)
  const applied = useToolState((state) => captionStyleOf(state.project))
  const generating = useSelector(
    captionsStore,
    (state) => state.model === 'transcribing'
  )
  return (
    <>
      <PanelField label={strings.captions.language}>
        <ToggleGroup
          type='single'
          aria-label={strings.captions.language}
          disabled={generating}
          value={language}
          onValueChange={(value) => {
            const next = CAPTION_LANGUAGES.find((id) => id === value)
            if (next) chooseCaptions({ language: next })
          }}
          className='w-full'
        >
          {CAPTION_LANGUAGES.map((id) => (
            <ToggleGroupItem
              key={id}
              value={id}
              aria-label={
                id === 'auto' ? strings.webCaptions.autoLabel : undefined
              }
            >
              {id === 'auto'
                ? strings.webCaptions.auto
                : strings.captions.languages[id]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </PanelField>
      <PanelField label={strings.captions.layout}>
        <ToggleGroup
          type='single'
          aria-label={strings.captions.layout}
          disabled={generating}
          value={layout}
          onValueChange={(value) => {
            const next = CAPTION_LAYOUT_IDS.find((id) => id === value)
            if (next) chooseCaptions({ layout: next })
          }}
          className='w-full'
        >
          {CAPTION_LAYOUT_IDS.map((id) => (
            <ToggleGroupItem key={id} value={id}>
              {strings.captions.layouts[id]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </PanelField>
      <PanelField label={strings.captions.style}>
        <ToggleGroup
          type='single'
          aria-label={strings.captions.style}
          disabled={generating}
          value={applied ?? chosen}
          onValueChange={(value) => {
            const style = CAPTION_STYLE_IDS.find((id) => id === value)
            if (!style) return
            chooseCaptions({ style, placement: null })
            edit((project) => restyleCaptions(project, style))
          }}
          className='w-full'
        >
          {CAPTION_STYLE_IDS.map((style) => (
            <ToggleGroupItem key={style} value={style}>
              {strings.captions.styles[style]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </PanelField>
    </>
  )
}

function ModelSection() {
  const model = useSelector(captionsStore, (state) => state.model)
  const device = useSelector(captionsStore, (state) => state.device)
  const size = `${WHISPER_DOWNLOAD_MB[device ?? 'wasm']} MB`
  return (
    <section
      aria-label={strings.webCaptions.model}
      className='flex flex-col gap-2 rounded-md border p-3'
    >
      <div className='flex flex-col'>
        <span className='text-sm font-medium'>{strings.webCaptions.model}</span>
        <span className='text-xs text-muted-foreground'>
          {model === 'checking'
            ? strings.webCaptions.checking
            : strings.webCaptions.modelInfo(size)}
        </span>
      </div>
      {model === 'missing' ? (
        <Button variant='secondary' onClick={() => void downloadModel()}>
          <DownloadIcon />
          {strings.webCaptions.download(size)}
        </Button>
      ) : null}
      {model === 'downloading' ? (
        <Progress label={strings.webCaptions.downloading} />
      ) : null}
      {model === 'ready' ? (
        <div className='flex items-center justify-between gap-2'>
          <span className='text-xs text-muted-foreground'>
            {strings.webCaptions.saved}
          </span>
          <Button variant='ghost' size='sm' onClick={() => void removeModel()}>
            {strings.webCaptions.removeModel}
          </Button>
        </div>
      ) : null}
    </section>
  )
}

function Actions() {
  const model = useSelector(captionsStore, (state) => state.model)
  const hasCaptions = useToolState((state) =>
    state.project.texts.some(isCaption)
  )
  const busy = model === 'transcribing' || model === 'downloading'
  return (
    <div className='flex flex-col gap-2'>
      {model === 'transcribing' ? (
        <Progress label={strings.captions.generating} />
      ) : (
        <Button
          disabled={model !== 'ready'}
          onClick={() => void generateCaptions()}
        >
          <ClosedCaptionIcon />
          {hasCaptions
            ? strings.captions.regenerate
            : strings.captions.generate}
        </Button>
      )}
      <Button
        variant='outline'
        disabled={busy}
        onClick={() => void importSubtitles()}
      >
        <UploadFileIcon />
        {strings.webCaptions.importFile}
      </Button>
      {hasCaptions ? (
        <div className='flex gap-2'>
          <Button
            variant='outline'
            className='flex-1'
            disabled={busy}
            onClick={() => openPanel(CAPTION_LINES_TOOL)}
          >
            <EditIcon />
            {strings.captions.editLines}
          </Button>
          <Button
            variant='outline'
            size='icon'
            aria-label={strings.captions.removeAll}
            disabled={busy}
            onClick={() => edit(removeCaptions)}
          >
            <DeleteIcon />
          </Button>
        </div>
      ) : null}
    </div>
  )
}

function Progress({ label }: { label: string }) {
  const progress = useSelector(captionsStore, (state) =>
    Math.round(state.progress * 100)
  )
  return (
    <div className='flex items-center gap-3'>
      <div className='flex min-w-0 flex-1 flex-col gap-1.5'>
        <span className='truncate text-xs text-muted-foreground'>{label}</span>
        <div
          role='progressbar'
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
          className='h-1 overflow-hidden rounded-full bg-muted'
        >
          <div
            className='h-full origin-left bg-primary transition-transform'
            style={{ transform: `scaleX(${progress / 100})` }}
          />
        </div>
      </div>
      <Button variant='outline' size='sm' onClick={cancelCaptions}>
        {strings.common.cancel}
      </Button>
    </div>
  )
}

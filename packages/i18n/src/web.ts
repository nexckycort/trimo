import { enAudioMix } from './en-audio-mix.ts'
import { enBrand } from './en-brand.ts'
import { enCompress } from './en-compress.ts'
import { enEditing } from './en-editing.ts'
import { enExport } from './en-export.ts'
import { enFeedback } from './en-feedback.ts'
import { enHome } from './en-home.ts'
import { enRecorder } from './en-recorder.ts'
import { enStoryboard } from './en-storyboard.ts'
import { enTemplates } from './en-templates.ts'
import { enTextDesigns } from './en-text-designs.ts'
import { enText } from './en-text.ts'
import { enTranscript } from './en-transcript.ts'
import { enVisual } from './en-visual.ts'
import { enWebAgent } from './en-web-agent.ts'
import { enWebArchive } from './en-web-archive.ts'
import { enWebAudioMix } from './en-web-audio-mix.ts'
import { enWebMedia } from './en-web-media.ts'
import { enWebProjects } from './en-web-projects.ts'
import { enWebTemplates } from './en-web-templates.ts'
import { enWebText } from './en-web-text.ts'
import { enWebTools } from './en-web-tools.ts'
import { enWebTransfer } from './en-web-transfer.ts'
import { enWebVisual } from './en-web-visual.ts'
import { enWeb } from './en-web.ts'
import { esAudioMix } from './es-audio-mix.ts'
import { esBrand } from './es-brand.ts'
import { esCompress } from './es-compress.ts'
import { esEditing } from './es-editing.ts'
import { esExport } from './es-export.ts'
import { esFeedback } from './es-feedback.ts'
import { esHome } from './es-home.ts'
import { esRecorder } from './es-recorder.ts'
import { esStoryboard } from './es-storyboard.ts'
import { esTemplates } from './es-templates.ts'
import { esTextDesigns } from './es-text-designs.ts'
import { esText } from './es-text.ts'
import { esTranscript } from './es-transcript.ts'
import { esVisual } from './es-visual.ts'
import { esWebAgent } from './es-web-agent.ts'
import { esWebArchive } from './es-web-archive.ts'
import { esWebAudioMix } from './es-web-audio-mix.ts'
import { esWebMedia } from './es-web-media.ts'
import { esWebProjects } from './es-web-projects.ts'
import { esWebTemplates } from './es-web-templates.ts'
import { esWebText } from './es-web-text.ts'
import { esWebTools } from './es-web-tools.ts'
import { esWebTransfer } from './es-web-transfer.ts'
import { esWebVisual } from './es-web-visual.ts'
import { esWeb } from './es-web.ts'

export { type Language, LANGUAGE_NAMES, LANGUAGES } from './languages.ts'

export const en = {
  ...enHome,
  ...enEditing,
  ...enText,
  ...enTextDesigns,
  ...enVisual,
  ...enBrand,
  ...enCompress,
  ...enExport,
  ...enFeedback,
  ...enRecorder,
  ...enTemplates,
  ...enTranscript,
  ...enWeb,
  ...enWebAgent,
  ...enWebProjects,
  ...enStoryboard,
  ...enWebTemplates,
  ...enWebMedia,
  ...enWebArchive,
  ...enAudioMix,
  ...enWebAudioMix,
  ...enWebText,
  ...enWebTransfer,
  ...enWebTools,
  ...enWebVisual,
}
export const es: typeof en = {
  ...esHome,
  ...esEditing,
  ...esText,
  ...esTextDesigns,
  ...esVisual,
  ...esBrand,
  ...esCompress,
  ...esExport,
  ...esFeedback,
  ...esRecorder,
  ...esTemplates,
  ...esTranscript,
  ...esWeb,
  ...esWebAgent,
  ...esWebProjects,
  ...esStoryboard,
  ...esWebTemplates,
  ...esWebMedia,
  ...esWebArchive,
  ...esAudioMix,
  ...esWebAudioMix,
  ...esWebText,
  ...esWebTransfer,
  ...esWebTools,
  ...esWebVisual,
}

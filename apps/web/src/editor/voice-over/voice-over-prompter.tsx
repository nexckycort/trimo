import { useRecorderSettings } from '../record/recorder-settings'
import { ScrollingScript } from '../record/teleprompter'
import { useVoiceOverPhase } from './voice-over-store'

export function VoiceOverPrompter() {
  const phase = useVoiceOverPhase()
  const prompter = useRecorderSettings().prompter
  if (phase === 'closed' || phase === 'saving') return null
  if (!prompter.visible || prompter.script.trim() === '') return null
  const recording = phase === 'recording'
  return (
    <ScrollingScript
      key={String(recording)}
      prompter={{ ...prompter, mirror: false }}
      recording={recording}
      className='bg-media-soft-scrim text-shadow-sm text-shadow-media-text-shadow'
    />
  )
}

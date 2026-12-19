import { createGranularEditTool, type EditSession } from './edit-tools.js'
import type { ToolDefinition } from './registry.js'

const tools = [
  {
    name: 'set_clip_animation',
    description: 'Set or clear a clip entrance or exit animation.',
  },
  {
    name: 'set_transition',
    description: 'Set or clear a transition on a clip or all clips.',
  },
  {
    name: 'set_stabilization',
    description: 'Set or clear clip stabilization.',
  },
  {
    name: 'clip_to_overlay',
    description: 'Move a main-track clip to an overlay track.',
  },
  {
    name: 'extract_audio',
    description: 'Extract a clip’s audio to an audio track.',
  },
  {
    name: 'replace_media',
    description: 'Replace the source media of a clip or overlay.',
  },
  {
    name: 'add_text',
    description:
      'Add a text overlay with optional template, placement and animation.',
  },
  {
    name: 'update_text',
    description:
      'Update a text overlay’s content, timing, style, placement or animation.',
  },
  {
    name: 'style_text_range',
    description: 'Style a character range within a text overlay.',
  },
  {
    name: 'duplicate_text',
    description: 'Duplicate a text overlay.',
  },
  {
    name: 'set_captions',
    description: 'Add, remove or restyle caption cues.',
  },
  {
    name: 'add_filter_segment',
    description: 'Add a filter segment to the timeline.',
  },
  {
    name: 'update_filter_segment',
    description: 'Update a filter segment’s kind, timing or intensity.',
  },
  {
    name: 'set_keyframe',
    description: 'Add or update a transform or placement keyframe.',
  },
  {
    name: 'remove_keyframe',
    description: 'Remove a transform or placement keyframe.',
  },
  {
    name: 'add_audio',
    description:
      'Add an audio asset, or only the sound of a video asset, to an audio track.',
  },
  {
    name: 'update_audio',
    description:
      'Update an audio clip’s source range, position, track, volume, fades, noiseReduction (0 to 1), enhanceVoice, voice (counts as speech for ducking) and duck ({amountDb, attackUs, releaseUs} lowers it under voices, null turns it off).',
  },
  {
    name: 'split_audio',
    description: 'Split an audio clip at a time.',
  },
  {
    name: 'set_track_muted',
    description: 'Mute or unmute the main or an audio track.',
  },
  {
    name: 'add_overlay',
    description: 'Add media as an overlay above the main timeline.',
  },
  {
    name: 'update_overlay',
    description: 'Update overlay timing, transform, look, volume or order.',
  },
  {
    name: 'set_canvas',
    description: 'Set the canvas aspect ratio and background.',
  },
  {
    name: 'set_markers',
    description: 'Clear and add timeline beat markers.',
  },
  {
    name: 'remove_silences',
    description:
      'Cut silent source ranges (from analyze_media) out of clips, keep padding around speech and shift later captions, overlays and audio so they stay in sync.',
  },
  {
    name: 'snap_cuts_to_beat',
    description:
      'Move main-track cuts to the nearest timeline beat marker within a tolerance without changing the length of the timeline.',
  },
] as const

export const createRemainingEditTools = (
  session: EditSession
): ToolDefinition[] =>
  tools.map((tool) => createGranularEditTool(session, tool))

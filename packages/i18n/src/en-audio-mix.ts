export const enAudioMix = {
  audioMix: {
    title: 'Mix check',
    tool: 'Mix',
    intro:
      'Measure the whole timeline using the same audio mixer as export. No clips are changed.',
    check: 'Analyze mix',
    recheck: 'Analyze again',
    progress: (percent: number) => `Mix analysis · ${percent}%`,
    stale: 'The mix changed. Analyze it again for current levels.',
    cancelledByPlayback: 'Mix analysis stopped for playback or export.',
    failed:
      'Could not analyze the mix. Check that the audio plays and that all sources are supported.',
    missing: 'An audio source is missing. Relink the media and try again.',
    tooLong: 'Mix check supports timelines up to 30 minutes.',
    pendingVoice:
      'Waiting for voice analysis so ducking is included in this check.',
    missingVoice:
      'Some voices could not be analyzed for ducking. The check uses the voice activity available now.',
    silent: 'The mix is silent. Check clip volume and track mute.',
    current: 'Current mix',
    integrated: 'Integrated loudness',
    peak: 'True peak',
    range: 'Loudness range',
    noLoudness:
      'No integrated reading. The audible content may be too short or too quiet.',
    target: 'Export normalization',
    estimate: 'Estimated export levels',
    gain: 'Gain',
    beforeEncoding:
      'Estimate before encoding. Does not change preview playback.',
    peakLimit:
      'To keep true peak at or below −1 dBTP, the export cannot reach the selected loudness with gain alone.',
    apply: 'Save export preference',
    applied: 'Saved. Export will use this setting by default.',
    regions: 'Loudest moments',
    regionHint:
      'Each time marks the start of the loudest 400 ms in that second. Select a time to jump there.',
  },
}
export type AudioMixStrings = typeof enAudioMix

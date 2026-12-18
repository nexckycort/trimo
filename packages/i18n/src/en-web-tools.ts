export const enWebTools = {
  webTranscript: {
    title: 'Transcript',
    hint: 'Select words or Shift-click a range to cut the video and audio. Captions spanning the cut get shorter.',
    unsupported:
      'Choose an unmuted video clip at normal speed, with no transitions, fades, or keyframe animations.',
    tooLong: (minutes: number) =>
      `Trim this clip to ${minutes} minutes or less before transcribing.`,
    transcribe: 'Transcribe clip',
    again: 'Transcribe again',
    cancelled: 'Transcription canceled.',
    empty: 'No timed speech was found in this clip.',
    failed:
      "Couldn't transcribe this clip. Check the source file and try again.",
    busy: 'Transcribing the clip…',
    untimed: 'This word has no reliable end time and cannot be selected.',
    local:
      'Speech is processed on this device. The first use requires a model download.',
    selectFillers: (count: number) => `Select filler suggestions (${count})`,
    suggestion: 'Possible filler word',
    clear: 'Clear selection',
    seek: 'Go to selection',
    review: 'Review cut',
    remove: 'Cut selected audio and video',
    confirm: 'Cut these words from your video?',
    summary: (count: number, seconds: string) =>
      `Selected words: ${count}. Time removed: ${seconds} s.`,
    confirmHint:
      'The timeline will close the gaps. Your source file stays intact, and Undo restores the entire cut.',
    word: (word: string, time: string) => `${word}, ${time}`,
    stale: 'The clip changed. Transcribe it again to refresh its timing.',
    speech:
      'Some word timings overlap. Include the overlapping words or adjust the cut on the timeline.',
    tiny: 'This selection would leave a piece shorter than 0.1 s. Change the selection or trim on the timeline.',
    whole:
      "This would remove the entire clip. Use Delete if that's what you want.",
    layers:
      'An audio clip or overlay starts inside the cut. Move it first or change the selection.',
    done: 'Transcript cut applied. You can undo it.',
  },
  webChapters: {
    downloadFile: 'Download .txt',
    copyYouTube: 'Copy YouTube text',
    copied: 'Copied. Paste it into the video description.',
    copyError: 'Could not copy the chapters.',
  },
  webTools: {
    inspector: 'Inspector',
    inspectorEmpty:
      'Select a clip on the timeline, then pick a tool to see its settings here.',
    shortcut: (keys: string) => `Shortcut: ${keys}`,
    freezing: 'Capturing the frame…',
    reversing: (percent: number) => `Reversing the clip… ${percent}%`,
  },
}

export type WebToolsStrings = typeof enWebTools

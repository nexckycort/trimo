export const enText = {
  motion: {
    title: 'Motion titles',
    lowerThird: 'Lower third',
    credits: 'Credits',
    telemetry: 'Telemetry',
    placeholder: 'Your title',
    subtitle: 'Your subtitle',
    speed: '120 km/h',
    stats: 'Trip statistics',
  },
  text: {
    add: 'Text',
    addText: 'Add text',
    style: 'Style',
    size: 'Size',
    placeholder: 'Your text',
    edit: 'Edit text',
    contentLabel: 'Text',
    background: 'Background',
    delete: 'Delete text',
    duplicate: 'Duplicate text',
    resize: 'Rotate and resize text',
    safeArea: 'Keep the text inside the box',
    move: 'Text position. Drag to move it and pinch to resize it.',
    colors: {
      white: 'White',
      black: 'Black',
      yellow: 'Yellow',
      red: 'Red',
      blue: 'Blue',
    },
    sizes: {
      small: { short: 'S', label: 'Small' },
      medium: { short: 'M', label: 'Medium' },
      large: { short: 'L', label: 'Large' },
    },
  },
  captions: {
    batch: {
      tools: 'Caption batch tools',
      replace: 'Find & replace',
      sync: 'Shift timing',
      find: 'Find',
      replacement: 'Replace with',
      wholeWord: 'Whole words',
      matchCase: 'Match case',
      replaceHelp:
        'Fix repeated words across all captions. Titles stay as they are.',
      replaceCount: (count: number) =>
        count === 1
          ? '1 caption will change.'
          : `${count} captions will change.`,
      skipCount: (count: number) =>
        count === 1
          ? '1 caption would become empty and will be kept.'
          : `${count} captions would become empty and will be kept.`,
      preview: 'Preview of the first changes',
      applyReplacement: 'Apply replacement',
      offset: 'Offset (ms)',
      offsetHelp:
        'Use a negative number for earlier captions or a positive number for later ones. All captions move together without changing length.',
      atStart: "Captions already start at 0:00 and can't move earlier.",
      atEnd:
        "Captions already reach the end of the video and can't move later.",
      limited: (offset: string) =>
        `Limited to ${offset} ms to keep captions inside the timeline.`,
      firstCue: (before: string, after: string) =>
        `First caption: ${before} → ${after}.`,
      applyShift: 'Apply timing shift',
    },
    title: 'Captions',
    language: 'Language',
    style: 'Caption style',
    generate: 'Generate',
    regenerate: 'Generate again',
    getLanguage: 'Download language',
    generating: 'Listening to your video…',
    importFile: 'Import .srt or .vtt',
    imported: (count: number) =>
      count === 1 ? '1 caption imported' : `${count} captions imported`,
    importFailed: 'This file has no captions Trimo can read.',
    fileTooLarge: 'Choose a subtitle file no larger than 1 MiB.',
    removeAll: 'Remove all captions',
    unavailable: 'This phone can’t create captions on the device.',
    notInstalled: 'Not downloaded',
    styles: { classic: 'Classic', bold: 'Bold', clean: 'Clean' },
    layout: 'Caption layout',
    layouts: { singleLine: 'Single line', multiLine: 'Multi-line' },
    lines: 'Lines',
    editLines: 'Edit captions',
    lineAt: (time: string) => `Caption at ${time}. Tap to go there.`,
    lineOptions: (time: string) => `More options for the caption at ${time}`,
    noLines: 'Generate captions to edit them here.',
    linked: 'Linked',
    unlinked: 'Unlinked',
    languages: {
      ca: 'Catalan',
      de: 'German',
      en: 'English',
      es: 'Spanish',
      fr: 'French',
      it: 'Italian',
      pt: 'Portuguese',
    },
    problems: {
      permission: {
        title: 'Allow speech recognition',
        description:
          'Trimo needs speech recognition to turn your video’s speech into captions. It runs on your phone and your audio never leaves it.',
        action: 'Open settings',
      },
      language: {
        title: 'Language not available',
        android:
          'Download the speech recognition pack for this language, then try again.',
        ios: 'Turn on Dictation for this language in Settings › General › Keyboard, then try again.',
        action: 'Download',
      },
      unavailable: {
        title: 'Captions aren’t available',
        description:
          'On-device speech recognition isn’t available on this phone. Trimo never sends your audio to the cloud.',
      },
      noSpeech: {
        title: 'No speech found',
        description: 'Trimo couldn’t hear anyone speaking in this video.',
      },
      failed: {
        title: 'Couldn’t create captions',
        description: 'Something went wrong while listening. Try again.',
      },
    },
  },
  textTemplates: {
    title: 'Templates',
    names: {
      title: 'Title',
      impact: 'Impact',
      vlog: 'Vlog',
      pastel: 'Pastel',
      caption: 'Caption',
      neon: 'Neon',
      headline: 'Headline',
      diary: 'Diary',
      marker: 'Marker',
      magazine: 'Magazine',
      retro: 'Retro',
      subtle: 'Subtle',
    },
  },
  words: {
    title: 'Words',
    pick: 'Tap the words to style',
    color: 'Word color',
    size: 'Word size',
    font: 'Word font',
    reset: 'Reset words',
    sameFont: 'Same',
    sizes: {
      small: { short: 'S', label: 'Smaller' },
      normal: { short: 'M', label: 'Same size' },
      large: { short: 'L', label: 'Larger' },
      huge: { short: 'XL', label: 'Much larger' },
    },
  },
  textStyle: {
    font: 'Font',
    systemFont: 'System',
    animation: 'Animation',
    animationIn: 'In',
    animationOut: 'Out',
    duration: 'Duration',
    preview: 'Preview',
    kinds: {
      none: 'None',
      fade: 'Fade',
      slideUp: 'Slide up',
      slideDown: 'Slide down',
      pop: 'Pop',
      typewriter: 'Typewriter',
      bounce: 'Bounce',
    },
    align: 'Alignment',
    aligns: { left: 'Align left', center: 'Center', right: 'Align right' },
    stroke: 'Outline',
    shadow: 'Shadow',
  },
}

export type TextStrings = typeof enText

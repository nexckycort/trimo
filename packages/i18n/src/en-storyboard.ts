export const enStoryboard = {
  storyboard: {
    readFailed: 'Could not read the storyboard. Try again.',
    title: 'Storyboard',
    local:
      'Your plan is saved with the project on this device. Markers you copy to the timeline travel with the project.',
    preflight:
      'Plan before importing. Open a shot to set its notes, status and position in the edit.',
    summary: (filmed: number, edited: number, total: number) =>
      'Filmed: ' + filmed + ' of ' + total + ' · In edit: ' + edited,
    add: 'New shot',
    edit: 'Edit',
    all: 'All shots',
    filter: 'Filter shots',
    fieldTitle: 'Shot title',
    fieldNotes: 'Shot notes',
    fieldStatus: 'Status',
    fieldCue: 'Timeline cue (seconds)',
    cueHint: 'Optional. Use the playhead or enter a time for later.',
    cueInvalid: 'Enter a time of zero or more, or leave the field blank.',
    emptyTitle: 'Give this shot a title.',
    noCue: 'No cue',
    outside: 'Outside the timeline',
    invalidSaved: 'The saved plan cannot be read. Trimo did not replace it.',
    decimalSeparator: '.',
    reset: 'Reset plan',
    resetTitle: 'Reset the storyboard?',
    resetBody:
      'This will replace the saved plan with an empty one. This cannot be undone.',
    cannotSave: 'Could not save the plan. Free up some storage and try again.',
    unset: 'Clear cue',
    capturePlayhead: 'Use playhead',
    jump: 'Go to cue',
    mark: 'Copy cues to timeline',
    markers: (count: number) =>
      count === 1 ? 'Added 1 marker.' : 'Added ' + count + ' markers.',
    unchanged: 'There are already markers at these times.',
    noMatches: 'No shots have this status.',
    up: 'Move up',
    down: 'Move down',
    deleteTitle: 'Delete this shot?',
    deleteBody: 'Markers you already copied to the timeline will be kept.',
    status: { planned: 'Planned', filmed: 'Filmed', inCut: 'In edit' },
  },
}

export type StoryboardStrings = typeof enStoryboard

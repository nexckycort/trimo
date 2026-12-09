export const reverseChanged = (before: boolean, after: boolean) =>
  before !== after

export const addedClipId = (
  before: readonly { id: string }[],
  after: readonly { id: string }[]
) => after.find((clip) => !before.some((item) => item.id === clip.id))?.id

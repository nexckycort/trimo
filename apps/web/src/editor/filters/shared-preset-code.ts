export const presetCodeOf = (search: { d?: string }, hash: string) =>
  search.d ?? hash.replace(/^#/, '')

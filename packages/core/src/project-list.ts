export const PROJECT_SORTS = ['recent', 'name', 'duration'] as const

export type ProjectSort = (typeof PROJECT_SORTS)[number]

type Listed = { name: string; updatedAt: number; durationUs: number }

export const visibleProjects = <Row extends Listed>(
  rows: readonly Row[],
  query: string,
  sort: ProjectSort,
  collator: Intl.Collator
): Row[] => {
  const needle = searchKey(query.trim())
  const matches = needle
    ? // oxlint-disable-next-line react-doctor/js-set-map-lookups -- substring search on a string, not an array scan
      rows.filter((row) => searchKey(row.name).includes(needle))
    : rows
  return [...matches].sort(comparators[sort](collator))
}

const searchKey = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()

const comparators = {
  recent: () => (a: Listed, b: Listed) => b.updatedAt - a.updatedAt,
  name: (collator: Intl.Collator) => (a: Listed, b: Listed) =>
    collator.compare(a.name, b.name),
  duration: () => (a: Listed, b: Listed) => b.durationUs - a.durationUs,
}

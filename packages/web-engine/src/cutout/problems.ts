export const NO_PERSON_FOUND = 'No person found in the source range'

export const isNoPersonError = (error: unknown) =>
  error instanceof Error && error.message === NO_PERSON_FOUND

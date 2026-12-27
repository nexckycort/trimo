import { constants, copyFile, link } from 'node:fs/promises'

export const publishExclusive = async (
  source: string,
  path: string,
  createLink = link
) => {
  try {
    await createLink(source, path)
  } catch (error) {
    if (
      !(
        error instanceof Error &&
        'code' in error &&
        (error.code === 'EPERM' ||
          error.code === 'ENOTSUP' ||
          error.code === 'EOPNOTSUPP')
      )
    )
      throw error
    await copyFile(source, path, constants.COPYFILE_EXCL)
  }
}

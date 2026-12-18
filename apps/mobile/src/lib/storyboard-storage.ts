import { File } from 'expo-file-system'
import { projectsDir } from './library'

const storyboardFile = (id: string) =>
  new File(projectsDir(), `${id}.storyboard`)

export const readStoryboard = async (id: string) => {
  const file = storyboardFile(id)
  return file.exists ? file.text() : null
}

export const writeStoryboard = async (id: string, text: string) => {
  const temp = new File(projectsDir(), `${id}.storyboard.tmp`)
  await temp.write(text)
  await temp.move(storyboardFile(id), { overwrite: true })
}

export const copyStoryboard = async (fromId: string, toId: string) => {
  const text = await readStoryboard(fromId)
  if (text !== null) await writeStoryboard(toId, text)
}

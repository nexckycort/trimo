import { File, Paths } from 'expo-file-system'
import { projectsDir } from './library'
import { projectExists } from './project-storage'

const sessionFile = (id: string) => new File(projectsDir(), `${id}.session`)

const editingFile = () => new File(Paths.document, 'editing.txt')

export const readSession = async (id: string) => {
  const file = sessionFile(id)
  return file.exists ? file.text() : null
}

export const writeSession = (id: string, session: string) =>
  sessionFile(id).write(session)

export const startEditing = (id: string) => void editingFile().write(id)

export const stopEditing = () => {
  const file = editingFile()
  if (file.exists) file.delete()
}

export const editingProjectId = () => {
  const file = editingFile()
  if (!file.exists) return null
  const id = file.textSync().trim()
  return projectExists(id) ? id : null
}

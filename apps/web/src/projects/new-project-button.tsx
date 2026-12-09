import { useNavigate } from '@tanstack/react-router'
import AddIcon from '~icons/material-symbols/add'
import { Button } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { importMedia } from '@/media/import-media'
import { createStoredProject } from './project-storage'

export const useCreateProject = () => {
  const navigate = useNavigate()
  return async (media: readonly File[] = []) => {
    const projectId = await createStoredProject()
    await navigate({
      to: '/editor/$projectId',
      params: { projectId },
    })
    await importMedia(media)
  }
}

export function NewProjectButton() {
  const create = useCreateProject()
  return (
    <Button onClick={() => void create()}>
      <AddIcon />
      {strings.projects.newProject}
    </Button>
  )
}

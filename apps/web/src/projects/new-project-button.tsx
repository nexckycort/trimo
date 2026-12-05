import { useNavigate } from '@tanstack/react-router'
import { createProject } from '@trimo/core'
import AddIcon from '~icons/material-symbols/add'
import { Button } from '@/components/ui/button'
import { language, strings } from '@/i18n/strings'
import { saveProject } from './project-storage'

export const useCreateProject = () => {
  const navigate = useNavigate()
  return async () => {
    const now = Date.now()
    const project = createProject({
      id: crypto.randomUUID(),
      name: new Date(now).toLocaleDateString(language),
      now,
    })
    await saveProject(project)
    await navigate({
      to: '/editor/$projectId',
      params: { projectId: project.id },
    })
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

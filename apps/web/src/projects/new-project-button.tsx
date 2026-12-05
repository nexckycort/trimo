import { useNavigate } from '@tanstack/react-router'
import AddIcon from '~icons/material-symbols/add'
import { Button } from '@/components/ui/button'
import { strings } from '@/i18n/strings'

export function NewProjectButton() {
  const navigate = useNavigate()
  return (
    <Button
      onClick={() =>
        navigate({
          to: '/editor/$projectId',
          params: { projectId: crypto.randomUUID() },
        })
      }
    >
      <AddIcon />
      {strings.projects.newProject}
    </Button>
  )
}

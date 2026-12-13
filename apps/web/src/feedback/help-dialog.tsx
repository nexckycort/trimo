import { useState } from 'react'
import BugIcon from '~icons/material-symbols/bug-report-outline'
import ChevronRightIcon from '~icons/material-symbols/chevron-right'
import HelpIcon from '~icons/material-symbols/help-outline'
import IdeaIcon from '~icons/material-symbols/lightbulb-outline'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Switch } from '@/components/ui/switch'
import { strings } from '@/i18n/strings'
import { nexo, setErrorReports } from '@/nexo/nexo'
import { BugReportForm, FeatureRequestForm } from './feedback-form-view'

const copy = strings.feedback

type View = 'menu' | 'idea' | 'bug'

export function HelpDialog() {
  const [view, setView] = useState<View>('menu')
  if (!nexo.enabled) return null
  return (
    <Dialog onOpenChange={(open) => open || setView('menu')}>
      <DialogTrigger asChild>
        <Button variant='ghost' size='icon' aria-label={copy.section}>
          <HelpIcon />
        </Button>
      </DialogTrigger>
      <DialogContent>
        {view === 'idea' ? <FeatureRequestForm /> : null}
        {view === 'bug' ? <BugReportForm /> : null}
        {view === 'menu' ? <HelpMenu open={setView} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function HelpMenu({ open }: { open: (view: View) => void }) {
  return (
    <>
      <DialogTitle>{copy.section}</DialogTitle>
      <DialogDescription className='sr-only'>{copy.section}</DialogDescription>
      <ul className='divide-y rounded-lg border'>
        <li>
          <MenuButton
            icon={IdeaIcon}
            label={copy.suggest}
            onClick={() => open('idea')}
          />
        </li>
        <li>
          <MenuButton
            icon={BugIcon}
            label={copy.report}
            onClick={() => open('bug')}
          />
        </li>
      </ul>
      <ErrorReportsRow />
    </>
  )
}

function MenuButton({
  icon: Icon,
  label,
  onClick,
}: {
  icon: typeof IdeaIcon
  label: string
  onClick: () => void
}) {
  return (
    <button
      type='button'
      onClick={onClick}
      className='flex w-full items-center gap-3 px-4 py-3 text-left text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none'
    >
      <Icon className='size-5 text-muted-foreground' />
      <span className='flex-1'>{label}</span>
      <ChevronRightIcon className='size-5 text-muted-foreground' />
    </button>
  )
}

function ErrorReportsRow() {
  const [enabled, setEnabled] = useState(nexo.isErrorReportingEnabled)
  return (
    <label className='flex items-start gap-3 text-sm'>
      <span className='grid flex-1 gap-0.5'>
        <span className='font-medium'>{copy.errorReports}</span>
        <span className='text-muted-foreground'>{copy.errorReportsHint}</span>
      </span>
      <Switch
        checked={enabled}
        aria-label={copy.errorReports}
        onCheckedChange={(next) => {
          setEnabled(next)
          setErrorReports(next)
        }}
      />
    </label>
  )
}

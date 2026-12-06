import ArrowDownIcon from '~icons/material-symbols/arrow-downward'
import ArrowUpIcon from '~icons/material-symbols/arrow-upward'
import DeleteIcon from '~icons/material-symbols/delete-outline'
import { Button } from '@/components/ui/button'
import { strings } from '@/i18n/strings'

export function BrandResourceActions({
  label,
  previous,
  next,
  remove,
}: {
  label: string
  previous: (() => void) | undefined
  next: (() => void) | undefined
  remove: () => void
}) {
  return (
    <div
      role='group'
      aria-label={strings.brand.kitOptions(label)}
      className='flex'
    >
      <Button
        variant='ghost'
        size='icon'
        disabled={!previous}
        onClick={previous}
        aria-label={strings.brand.moveEarlier}
      >
        <ArrowUpIcon />
      </Button>
      <Button
        variant='ghost'
        size='icon'
        disabled={!next}
        onClick={next}
        aria-label={strings.brand.moveLater}
      >
        <ArrowDownIcon />
      </Button>
      <Button
        variant='ghost'
        size='icon'
        onClick={remove}
        aria-label={strings.brand.remove}
      >
        <DeleteIcon />
      </Button>
    </div>
  )
}

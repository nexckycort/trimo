import BrandFamilyIcon from '~icons/material-symbols/brand-family'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { BrandPanel } from '@/editor/brand/brand-panel'
import { strings } from '@/i18n/strings'

export function BrandKitsButton() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant='outline'>
          <BrandFamilyIcon />
          {strings.brand.title}
        </Button>
      </DialogTrigger>
      <DialogContent className='max-h-[85dvh] overflow-y-auto'>
        <DialogTitle>{strings.brand.title}</DialogTitle>
        <DialogDescription>{strings.brand.myKits}</DialogDescription>
        <BrandPanel />
      </DialogContent>
    </Dialog>
  )
}

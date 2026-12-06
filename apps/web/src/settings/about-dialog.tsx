import type { ComponentType, SVGProps } from 'react'
import ChevronRightIcon from '~icons/material-symbols/chevron-right'
import CodeIcon from '~icons/material-symbols/code'
import InfoIcon from '~icons/material-symbols/info-outline'
import LicenseIcon from '~icons/material-symbols/license-outline'
import MailIcon from '~icons/material-symbols/mail-outline'
import OpenInNewIcon from '~icons/material-symbols/open-in-new'
import PrivacyIcon from '~icons/material-symbols/verified-user-outline'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { strings } from '@/i18n/strings'
import {
  CONTACT_EMAIL,
  GITHUB_URL,
  LICENSE_URL,
  PRIVACY_URL,
  WEBSITE_URL,
} from './links'

const copy = strings.settings
const version = import.meta.env.VITE_TRIMO_VERSION
const commit = import.meta.env.VITE_TRIMO_COMMIT

const LINKS = [
  { label: copy.privacy, href: PRIVACY_URL, icon: PrivacyIcon },
  { label: copy.website, href: WEBSITE_URL, icon: OpenInNewIcon },
  { label: copy.sourceCode, href: GITHUB_URL, icon: CodeIcon },
  { label: copy.license, href: LICENSE_URL, icon: LicenseIcon },
  { label: copy.contact, href: `mailto:${CONTACT_EMAIL}`, icon: MailIcon },
]

export function AboutDialog() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant='ghost' size='icon' aria-label={copy.about}>
          <InfoIcon />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <div className='flex items-center gap-4'>
          <img src='/favicon.svg' alt='' className='size-16 rounded-2xl' />
          <div className='grid gap-1'>
            <div className='flex flex-wrap items-center gap-2'>
              <DialogTitle>Trimo</DialogTitle>
              {version ? (
                <span className='rounded-full bg-primary-subtle px-2.5 py-0.5 text-xs font-semibold'>
                  {copy.version(version)}
                </span>
              ) : null}
            </div>
            <DialogDescription>{copy.tagline}</DialogDescription>
            {commit ? (
              <p className='text-xs text-muted-foreground'>
                {copy.build(commit)}
              </p>
            ) : null}
          </div>
        </div>
        <ul className='divide-y rounded-lg border'>
          {LINKS.map((link) => (
            <li key={link.href}>
              <AboutLink {...link} />
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  )
}

function AboutLink({
  label,
  href,
  icon: Icon,
}: {
  label: string
  href: string
  icon: ComponentType<SVGProps<SVGSVGElement>>
}) {
  return (
    <a
      href={href}
      target='_blank'
      rel='noreferrer'
      className='flex items-center gap-3 px-4 py-3 text-sm outline-none hover:bg-muted focus-visible:bg-muted'
    >
      <Icon className='size-5' aria-hidden />
      <span className='flex-1'>{label}</span>
      <ChevronRightIcon className='size-4 text-muted-foreground' aria-hidden />
    </a>
  )
}

import { useLocation, useNavigate, useSearch } from '@tanstack/react-router'
import { decodeSharedPreset } from '@trimo/core'
import { useState } from 'react'
import ErrorIcon from '~icons/material-symbols/error'
import TuneIcon from '~icons/material-symbols/tune'
import { Button } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { FilterSwatch } from './filter-swatch'
import { importLookPreset } from './look-presets-store'
import { presetCodeOf } from './shared-preset-code'

export function SharedPresetPage() {
  const navigate = useNavigate()
  const search = useSearch({ from: '/f' })
  const hash = useLocation({ select: (location) => location.hash })
  const [added, setAdded] = useState<string | null>(null)
  const decoded = decodeSharedPreset(presetCodeOf(search, hash))
  const close = () => void navigate({ to: '/' })
  return (
    <main className='mx-auto flex max-w-sm flex-col gap-6 px-5 py-12'>
      <h1 className='text-xl font-semibold'>
        {strings.filters.importPresetTitle}
      </h1>
      {decoded._tag === 'Ok' ? (
        <>
          <div className='flex flex-col items-center gap-3 text-center'>
            <span className='relative flex size-18 items-center justify-center overflow-hidden rounded-xl bg-muted text-muted-foreground [&_svg]:size-7'>
              {decoded.preset.filter ? (
                <FilterSwatch kind={decoded.preset.filter} />
              ) : (
                <TuneIcon aria-hidden />
              )}
            </span>
            <p role='status'>
              {added === null
                ? strings.filters.importPresetBody(decoded.preset.name)
                : strings.filters.presetImported(added)}
            </p>
          </div>
          {added === null ? (
            <div className='flex flex-col gap-2'>
              <Button
                onClick={() =>
                  void importLookPreset({
                    ...decoded.preset,
                    id: crypto.randomUUID(),
                  }).then(setAdded)
                }
              >
                {strings.filters.importPreset}
              </Button>
              <Button variant='outline' onClick={close}>
                {strings.common.cancel}
              </Button>
            </div>
          ) : (
            <Button onClick={close}>{strings.common.done}</Button>
          )}
        </>
      ) : (
        <>
          <div className='flex flex-col items-center gap-3 text-center'>
            <ErrorIcon aria-hidden className='size-10 text-destructive' />
            <p role='alert'>
              {decoded._tag === 'FromNewerVersion'
                ? strings.filters.presetLinkNewer
                : strings.filters.presetLinkInvalid}
            </p>
          </div>
          <Button onClick={close}>{strings.common.close}</Button>
        </>
      )}
    </main>
  )
}

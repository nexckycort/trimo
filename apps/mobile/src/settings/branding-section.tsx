import { WATERMARK_EDGES, WATERMARK_SIDES } from '@trimo/core'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItemText,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useExportPreference } from '@/export/use-export-preference'
import { strings } from '@/i18n/strings'
import { useSettingsRowStyle } from './settings-row-style'
import {
  SettingsRowContent,
  SettingsSection,
  SettingsSeparator,
  SettingsSwitch,
} from './settings-rows'
import { WatermarkPreview } from './watermark-preview'

const copy = strings.branding

export function BrandingSection() {
  const [preference, prefer] = useExportPreference()
  const watermark = preference.watermark ?? false
  const edge = preference.watermarkEdge ?? 'bottom'
  const side = preference.watermarkSide ?? 'right'
  return (
    <SettingsSection title={copy.section}>
      <SettingsSwitch
        symbol={{
          ios: 'signature',
          android: 'branding_watermark',
          web: 'branding_watermark',
        }}
        label={copy.watermark}
        hint={copy.watermarkHint}
        checked={watermark}
        onCheckedChange={(next) => prefer({ watermark: next })}
      />
      {watermark ? (
        <>
          <WatermarkPreview edge={edge} side={side} />
          <SettingsSeparator />
          <WatermarkPositionRow edge={edge} side={side} onChange={prefer} />
        </>
      ) : null}
      <SettingsSeparator />
      <SettingsSwitch
        symbol={{ ios: 'film', android: 'movie', web: 'movie' }}
        label={copy.outro}
        hint={copy.outroHint}
        checked={preference.outro ?? false}
        onCheckedChange={(outro) => prefer({ outro })}
      />
    </SettingsSection>
  )
}

type Edge = (typeof WATERMARK_EDGES)[number]
type Side = (typeof WATERMARK_SIDES)[number]

function WatermarkPositionRow({
  edge,
  side,
  onChange,
}: {
  edge: Edge
  side: Side
  onChange: (place: { watermarkEdge: Edge; watermarkSide: Side }) => void
}) {
  const row = useSettingsRowStyle()
  const current = copy.corners[edge][side]
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        accessibilityLabel={`${copy.position}, ${current}`}
        android_ripple={row.ripple}
        style={row.style}
      >
        <SettingsRowContent
          symbol={{
            ios: 'square.grid.2x2',
            android: 'grid_view',
            web: 'grid_view',
          }}
          label={copy.position}
          value={current}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end'>
        {CORNERS.map((corner) => (
          <DropdownMenuRadioItem
            key={`${corner.watermarkEdge}-${corner.watermarkSide}`}
            checked={
              corner.watermarkEdge === edge && corner.watermarkSide === side
            }
            onSelect={() => onChange(corner)}
          >
            <DropdownMenuItemText>
              {copy.corners[corner.watermarkEdge][corner.watermarkSide]}
            </DropdownMenuItemText>
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const CORNERS = WATERMARK_EDGES.flatMap((watermarkEdge) =>
  WATERMARK_SIDES.map((watermarkSide) => ({ watermarkEdge, watermarkSide }))
)

import { Spacing } from '@trimo/theme'
import { useRouter } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import { Image, Text, View } from 'react-native'
import { Button, ButtonIcon } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuItemIcon,
  DropdownMenuItemText,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { MIN_TOUCH } from '@/components/ui/tokens'
import { useSetCompressVideos } from '@/compress/compress-queue'
import { strings } from '@/i18n/strings'
import { pickVideos } from '@/lib/media-import'
import { pickProjectFile } from '@/project-io/import-project'
import { importRoute } from '@/project-io/import-route'
import { createStyles, useColors } from '@/theme/use-theme'
import { MORE } from './symbols'

const SYMBOL = require('../../assets/images/symbol.png')

export function HomeHeader({ onRecord }: { onRecord: () => void }) {
  const colors = useColors()
  const styles = useStyles()
  const { push } = useRouter()
  const setCompressVideos = useSetCompressVideos()

  const compress = async () => {
    const videos = await pickVideos()
    if (videos.length === 0) return
    setCompressVideos(videos)
    push('/compress')
  }

  const importProject = async () => {
    const uri = await pickProjectFile()
    if (uri) push(importRoute(uri))
  }

  return (
    <View style={styles.header}>
      <View accessible accessibilityRole='header' style={styles.brand}>
        <View style={styles.mark}>
          <Image
            source={SYMBOL}
            resizeMode='contain'
            tintColor={colors.primaryForeground}
            style={styles.symbol}
          />
        </View>
        <Text style={styles.wordmark}>trimo.</Text>
      </View>
      <View style={styles.actions}>
        <DropdownMenu>
          <DropdownMenuTrigger
            testID='home-more'
            accessibilityLabel={strings.projects.more}
            android_ripple={{
              color: colors.ripple,
              borderless: true,
              radius: MIN_TOUCH / 2,
            }}
            style={styles.more}
          >
            <SymbolView
              name={MORE}
              size={22}
              weight='semibold'
              tintColor={colors.foreground}
            />
          </DropdownMenuTrigger>
          <DropdownMenuContent align='end'>
            <DropdownMenuItem onSelect={onRecord}>
              <DropdownMenuItemIcon name={RECORD} />
              <DropdownMenuItemText>
                {strings.recorder.record}
              </DropdownMenuItemText>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void compress()}>
              <DropdownMenuItemIcon name={COMPRESS} />
              <DropdownMenuItemText>
                {strings.compress.open}
              </DropdownMenuItemText>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void importProject()}>
              <DropdownMenuItemIcon name={IMPORT} />
              <DropdownMenuItemText>
                {strings.projects.importProject}
              </DropdownMenuItemText>
            </DropdownMenuItem>
            <DropdownMenuItem
              testID='connect-pc'
              onSelect={() => push('/connect')}
            >
              <DropdownMenuItemIcon name={CONNECT} />
              <DropdownMenuItemText>
                {strings.transfer.screenTitle}
              </DropdownMenuItemText>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button
          variant='ghost'
          size='icon'
          testID='home-settings'
          accessibilityLabel={strings.settings.title}
          onPress={() => push('/settings')}
        >
          <ButtonIcon name={SETTINGS} />
        </Button>
      </View>
    </View>
  )
}

const RECORD = { ios: 'video', android: 'videocam', web: 'videocam' } as const
const COMPRESS = {
  ios: 'arrow.down.right.and.arrow.up.left',
  android: 'compress',
  web: 'compress',
} as const
const IMPORT = {
  ios: 'square.and.arrow.down',
  android: 'download',
  web: 'download',
} as const
const CONNECT = { ios: 'wifi', android: 'wifi', web: 'wifi' } as const
const SETTINGS = {
  ios: 'gearshape',
  android: 'settings',
  web: 'settings',
} as const

const MARK_SIZE = 36

const useStyles = createStyles((colors) => ({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Spacing.md,
    paddingBottom: Spacing.md,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  mark: {
    width: MARK_SIZE,
    height: MARK_SIZE,
    borderRadius: 9,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  symbol: { width: 24, height: 24 },
  wordmark: {
    color: colors.foreground,
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: -1,
  },
  actions: { flexDirection: 'row', alignItems: 'center' },
  more: {
    width: MIN_TOUCH,
    height: MIN_TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
  },
}))

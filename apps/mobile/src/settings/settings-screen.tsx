import { Spacing } from '@trimo/theme'
import Constants from 'expo-constants'
import { useRouter } from 'expo-router'
import {
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { Button, ButtonIcon } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { appVersion } from '@/lib/app-version'
import { nexo } from '@/lib/nexo'
import { readable } from '@/shell/layout'
import { createStyles } from '@/theme/use-theme'
import { BrandingSection } from './branding-section'
import { HelpSection } from './help-section'
import { LanguageRow } from './language-row'
import {
  SettingsLink,
  SettingsSection,
  SettingsSeparator,
} from './settings-rows'
import { ThemeRow } from './theme-row'
import { UpdateSection } from './update-section'

const ICON = require('../../assets/images/icon.png')

export function SettingsScreen() {
  const insets = useSafeAreaInsets()
  const styles = useStyles()
  const { back } = useRouter()
  const version = appVersion(Constants.expoConfig, Platform.OS)
  return (
    <SafeAreaView edges={EDGES} style={styles.screen}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + Spacing.xl },
        ]}
      >
        <View style={styles.heading}>
          <Button
            variant='ghost'
            size='icon'
            accessibilityLabel={strings.common.back}
            onPress={() => back()}
          >
            <ButtonIcon name={BACK} />
          </Button>
          <Text accessibilityRole='header' style={styles.title}>
            {strings.settings.title}
          </Text>
        </View>
        <View style={styles.app}>
          <Image source={ICON} style={styles.icon} />
          <View style={styles.identity}>
            <View style={styles.nameRow}>
              <Text style={styles.name}>Trimo</Text>
              {version ? (
                <View style={styles.version}>
                  <Text style={styles.versionText}>
                    {strings.settings.version(version)}
                  </Text>
                </View>
              ) : null}
            </View>
            <Text style={styles.tagline}>{strings.settings.tagline}</Text>
          </View>
        </View>
        <SettingsSection>
          <SettingsLink
            label={strings.settings.privacy}
            url='https://trimo.evuo.cc/privacidad/'
            symbol={{
              ios: 'checkmark.shield',
              android: 'verified_user',
              web: 'shield',
            }}
          />
          <SettingsSeparator />
          <SettingsLink
            label={strings.settings.website}
            url='https://trimo.evuo.cc'
            symbol={{
              ios: 'arrow.up.right.square',
              android: 'open_in_new',
              web: 'open_in_new',
            }}
          />
          <SettingsSeparator />
          <SettingsLink
            label={strings.settings.contact}
            url='mailto:hello@evuo.cc'
            symbol={{ ios: 'envelope', android: 'mail', web: 'mail' }}
          />
        </SettingsSection>
        <SettingsSection title={strings.settings.preferences}>
          <LanguageRow />
          <SettingsSeparator />
          <ThemeRow />
        </SettingsSection>
        <BrandingSection />
        <UpdateSection />
        {nexo.enabled ? <HelpSection /> : null}
      </ScrollView>
    </SafeAreaView>
  )
}

const EDGES = ['top', 'left', 'right'] as const

const BACK = {
  ios: 'chevron.left',
  android: 'arrow_back',
  web: 'arrow_back',
} as const

const useStyles = createStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { ...readable, paddingHorizontal: Spacing.lg, gap: Spacing.xl },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingTop: Spacing.sm,
    marginLeft: -Spacing.md,
  },
  title: { color: colors.foreground, fontSize: 24, fontWeight: '700' },
  app: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.lg,
    padding: Spacing.lg,
    borderRadius: 20,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  icon: {
    width: 64,
    height: 64,
    borderRadius: 16,
    borderCurve: 'continuous',
  },
  identity: { flex: 1, gap: Spacing.xs },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  name: { color: colors.foreground, fontSize: 22, fontWeight: '700' },
  version: {
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: colors.primarySubtle,
  },
  versionText: { color: colors.foreground, fontSize: 13, fontWeight: '600' },
  tagline: { color: colors.mutedForeground, fontSize: 14 },
}))

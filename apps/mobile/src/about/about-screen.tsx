import Constants from 'expo-constants'
import { useRouter } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import { Image, Pressable, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Colors, Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { AboutLink, AboutLinks, AboutSeparator } from './about-links'

const ICON = require('../../assets/images/icon.png')

export function AboutScreen() {
  const router = useRouter()
  const version = Constants.expoConfig?.version
  return (
    <SafeAreaView style={styles.sheet} edges={['bottom']}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole='button'
          accessibilityLabel={strings.common.close}
          onPress={() => router.back()}
          hitSlop={12}
        >
          <SymbolView
            name={{ ios: 'xmark', android: 'close', web: 'close' }}
            size={18}
            tintColor={Colors.textSecondary}
          />
        </Pressable>
      </View>
      <View style={styles.identity}>
        <Image source={ICON} style={styles.icon} />
        <Text style={styles.name}>Trimo</Text>
        {version ? (
          <Text style={styles.meta}>{strings.about.version(version)}</Text>
        ) : null}
        <Text style={styles.meta}>{strings.about.tagline}</Text>
      </View>
      <AboutLinks>
        <AboutLink
          label={strings.about.privacy}
          url='https://trimo.nyv.app/privacidad'
          symbol={{ ios: 'hand.raised', android: 'privacy_tip', web: 'shield' }}
        />
        <AboutSeparator />
        <AboutLink
          label={strings.about.website}
          url='https://trimo.nyv.app'
          symbol={{ ios: 'globe', android: 'language', web: 'language' }}
        />
        <AboutSeparator />
        <AboutLink
          label={strings.about.contact}
          url='mailto:hola@nyv.app'
          symbol={{ ios: 'envelope', android: 'mail', web: 'mail' }}
        />
      </AboutLinks>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  sheet: { backgroundColor: Colors.background, paddingBottom: Spacing.xl },
  header: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.xl,
  },
  identity: {
    alignItems: 'center',
    gap: Spacing.xs,
    paddingBottom: Spacing.xl,
  },
  icon: {
    width: 72,
    height: 72,
    borderRadius: 16,
    borderCurve: 'continuous',
    marginBottom: Spacing.sm,
  },
  name: { color: Colors.text, fontSize: 22, fontWeight: '700' },
  meta: { color: Colors.textSecondary, fontSize: 14 },
})

import { SymbolView, type SymbolViewProps } from 'expo-symbols'
import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { strings } from '@/i18n/strings'
import { useToolStore } from '../tools/tool-store'
import type { SocialLayout } from './social-layouts'

export function SocialPreviewOverlay() {
  const layout = useToolStore((state) => state.socialLayout)
  const [frame, setFrame] = useState({ width: 0, height: 0 })
  const width = frame.width
  return (
    <View
      pointerEvents='none'
      style={StyleSheet.absoluteFill}
      onLayout={(event) =>
        setFrame({
          width: event.nativeEvent.layout.width,
          height: event.nativeEvent.layout.height,
        })
      }
    >
      {layout && width > 0 && frame.height > width ? (
        <SocialChrome layout={LAYOUTS[layout]} unit={width / 100} />
      ) : null}
    </View>
  )
}

type Chrome = {
  railBottom: `${number}%`
  captionBottom: `${number}%`
  avatarOnRail: boolean
  rail: readonly RailItem[]
}

type RailItem = {
  id: string
  symbol: SymbolViewProps['name']
  count: string | null
}

function SocialChrome({ layout, unit }: { layout: Chrome; unit: number }) {
  const icon = unit * 8
  const text = { fontSize: unit * 3.4 }
  return (
    <>
      <View
        style={[
          styles.rail,
          { bottom: layout.railBottom, right: unit * 2.5, gap: unit * 4 },
        ]}
      >
        {layout.avatarOnRail ? (
          <View style={[styles.avatar, avatarSize(unit * 10)]} />
        ) : null}
        {layout.rail.map((item) => (
          <View key={item.id} style={styles.railItem}>
            <SymbolView name={item.symbol} size={icon} tintColor='#ffffff' />
            {item.count ? (
              <Text style={[styles.label, text]}>{item.count}</Text>
            ) : null}
          </View>
        ))}
      </View>
      <View
        style={[
          styles.caption,
          {
            bottom: layout.captionBottom,
            left: unit * 3.5,
            right: unit * 20,
            gap: unit * 1.5,
          },
        ]}
      >
        <View style={[styles.row, { gap: unit * 2 }]}>
          {layout.avatarOnRail ? null : (
            <View style={[styles.avatar, avatarSize(unit * 7)]} />
          )}
          <Text style={[styles.label, styles.name, text]}>
            {strings.socialPreview.name}
          </Text>
          {layout.avatarOnRail ? null : (
            <View
              style={[
                styles.follow,
                { paddingHorizontal: unit * 2, borderRadius: unit * 1.5 },
              ]}
            >
              <Text style={[styles.label, text]}>
                {strings.socialPreview.follow}
              </Text>
            </View>
          )}
        </View>
        <Text style={[styles.label, text]} numberOfLines={2}>
          {strings.socialPreview.description}
        </Text>
        <View style={[styles.row, { gap: unit * 1.5 }]}>
          <SymbolView name={MUSIC} size={unit * 3.4} tintColor='#ffffff' />
          <Text style={[styles.label, text]} numberOfLines={1}>
            {strings.socialPreview.sound}
          </Text>
        </View>
      </View>
    </>
  )
}

const avatarSize = (size: number) => ({
  width: size,
  height: size,
  borderRadius: size / 2,
})

const HEART = {
  ios: 'heart.fill',
  android: 'favorite',
  web: 'favorite',
} as const
const COMMENT = {
  ios: 'bubble.right.fill',
  android: 'chat_bubble',
  web: 'chat_bubble',
} as const
const SAVE = {
  ios: 'bookmark.fill',
  android: 'bookmark',
  web: 'bookmark',
} as const
const SHARE = {
  ios: 'arrowshape.turn.up.right.fill',
  android: 'share',
  web: 'share',
} as const
const MORE = {
  ios: 'ellipsis',
  android: 'more_horiz',
  web: 'more_horiz',
} as const
const MUSIC = {
  ios: 'music.note',
  android: 'music_note',
  web: 'music_note',
} as const

const LAYOUTS: Record<SocialLayout, Chrome> = {
  tiktok: {
    railBottom: '18%',
    captionBottom: '5%',
    avatarOnRail: true,
    rail: [
      { id: 'like', symbol: HEART, count: '12K' },
      { id: 'comment', symbol: COMMENT, count: '345' },
      { id: 'save', symbol: SAVE, count: '1.2K' },
      { id: 'share', symbol: SHARE, count: '89' },
    ],
  },
  reels: {
    railBottom: '8%',
    captionBottom: '4%',
    avatarOnRail: false,
    rail: [
      { id: 'like', symbol: HEART, count: '12K' },
      { id: 'comment', symbol: COMMENT, count: '345' },
      { id: 'share', symbol: SHARE, count: '89' },
      { id: 'more', symbol: MORE, count: null },
    ],
  },
  shorts: {
    railBottom: '14%',
    captionBottom: '6%',
    avatarOnRail: false,
    rail: [
      { id: 'like', symbol: HEART, count: '12K' },
      { id: 'comment', symbol: COMMENT, count: '345' },
      { id: 'share', symbol: SHARE, count: null },
      { id: 'more', symbol: MORE, count: null },
    ],
  },
}

const styles = StyleSheet.create({
  rail: { position: 'absolute', alignItems: 'center' },
  railItem: { alignItems: 'center' },
  caption: { position: 'absolute' },
  row: { flexDirection: 'row', alignItems: 'center' },
  avatar: {
    backgroundColor: '#9aa0a6',
    borderWidth: 1.5,
    borderColor: '#ffffff',
  },
  label: {
    color: '#ffffff',
    textShadowColor: 'rgba(0, 0, 0, 0.6)',
    textShadowRadius: 3,
  },
  name: { fontWeight: '700' },
  follow: { borderWidth: 1, borderColor: '#ffffff' },
})

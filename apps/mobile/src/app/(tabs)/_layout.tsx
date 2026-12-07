import { Tabs } from 'expo-router'
import type { BottomTabBarProps } from 'expo-router/js-tabs'
import { SymbolView } from 'expo-symbols'
import type { ColorValue } from 'react-native'
import { strings } from '@/i18n/strings'
import { TabBar } from '@/shell/tab-bar'
import { useColors } from '@/theme/use-theme'

export default function TabsLayout() {
  const colors = useColors()
  return (
    <Tabs
      tabBar={renderTabBar}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      <Tabs.Screen
        name='index'
        options={{
          title: strings.tabs.videos,
          tabBarIcon: videosIcon,
        }}
      />
      <Tabs.Screen
        name='templates'
        options={{
          title: strings.tabs.templates,
          tabBarIcon: templatesIcon,
        }}
      />
      <Tabs.Screen
        name='brand'
        options={{
          title: strings.tabs.brand,
          tabBarIcon: brandIcon,
        }}
      />
      <Tabs.Screen
        name='settings'
        options={{
          title: strings.tabs.settings,
          tabBarIcon: settingsIcon,
        }}
      />
    </Tabs>
  )
}

const renderTabBar = (props: BottomTabBarProps) => <TabBar {...props} />

const videosIcon = ({ focused, color }: TabIconProps) => (
  <SymbolView
    name={{
      ios: focused ? 'play.rectangle.fill' : 'play.rectangle',
      android: 'smart_display',
      web: 'smart_display',
    }}
    size={24}
    tintColor={color}
  />
)

const templatesIcon = ({ focused, color }: TabIconProps) => (
  <SymbolView
    name={{
      ios: focused ? 'square.grid.2x2.fill' : 'square.grid.2x2',
      android: 'dashboard',
      web: 'dashboard',
    }}
    size={24}
    tintColor={color}
  />
)

const brandIcon = ({ focused, color }: TabIconProps) => (
  <SymbolView
    name={{
      ios: focused ? 'paintpalette.fill' : 'paintpalette',
      android: 'palette',
      web: 'palette',
    }}
    size={24}
    tintColor={color}
  />
)

const settingsIcon = ({ focused, color }: TabIconProps) => (
  <SymbolView
    name={{
      ios: focused ? 'gearshape.fill' : 'gearshape',
      android: 'settings',
      web: 'settings',
    }}
    size={24}
    tintColor={color}
  />
)

type TabIconProps = { focused: boolean; color: ColorValue }

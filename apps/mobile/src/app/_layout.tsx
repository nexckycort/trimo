import { DarkTheme, Stack, ThemeProvider } from 'expo-router'
import { StatusBar, StyleSheet } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { Colors } from '@/constants/theme'

const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: Colors.background },
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <ThemeProvider value={theme}>
        <StatusBar barStyle='light-content' />
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name='index' />
          <Stack.Screen
            name='editor/[id]'
            options={{ gestureEnabled: false, animation: 'fade' }}
          />
          <Stack.Screen
            name='editor/export'
            options={{
              presentation: 'formSheet',
              sheetAllowedDetents: 'fitToContents',
              sheetGrabberVisible: true,
              contentStyle: { backgroundColor: Colors.background },
            }}
          />
        </Stack>
      </ThemeProvider>
    </GestureHandlerRootView>
  )
}

const styles = StyleSheet.create({ root: { flex: 1 } })

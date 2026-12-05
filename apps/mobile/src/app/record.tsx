import { StatusBar } from 'react-native'
import { RecordScreen } from '@/recorder/record-screen'
import { ThemeScope } from '@/theme/theme-scope'

export default function RecordRoute() {
  return (
    <ThemeScope name='dark'>
      <StatusBar barStyle='light-content' />
      <RecordScreen />
    </ThemeScope>
  )
}

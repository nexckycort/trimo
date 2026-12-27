import * as Haptics from 'expo-haptics'

export const lightTick = () => {
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
}

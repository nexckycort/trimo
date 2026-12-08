import { sharedPresetCode } from '@trimo/core'

export const sharedPresetPath = (url: string) => {
  if (!/^https:\/\/trimo\.nyv\.app\/f(?:[/?#]|$)/i.test(url)) return null
  const code = sharedPresetCode(url)
  return code === null ? '/filter' : `/filter?d=${code}`
}

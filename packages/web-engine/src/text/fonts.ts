import robotoLatin from '@fontsource/roboto/files/roboto-latin-700-normal.woff2?url'
import robotoLatinExt from '@fontsource/roboto/files/roboto-latin-ext-700-normal.woff2?url'
import { SYSTEM_FONT } from '@trimo/core'
import { familyName } from './families.ts'

type FontFile = { url: string; unicodeRange?: string }

export const TEXT_FONT_FILES: Readonly<Record<string, readonly FontFile[]>> = {
  [SYSTEM_FONT]: [
    {
      url: robotoLatin,
      unicodeRange:
        'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
    },
    {
      url: robotoLatinExt,
      unicodeRange:
        'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF',
    },
  ],
  'Poppins-Bold': [
    {
      url: new URL(
        '../../../../apps/mobile/modules/trimo-engine/fonts/Poppins-Bold.ttf',
        import.meta.url
      ).href,
    },
  ],
  'Anton-Regular': [
    {
      url: new URL(
        '../../../../apps/mobile/modules/trimo-engine/fonts/Anton-Regular.ttf',
        import.meta.url
      ).href,
    },
  ],
  'BebasNeue-Regular': [
    {
      url: new URL(
        '../../../../apps/mobile/modules/trimo-engine/fonts/BebasNeue-Regular.ttf',
        import.meta.url
      ).href,
    },
  ],
  'AbrilFatface-Regular': [
    {
      url: new URL(
        '../../../../apps/mobile/modules/trimo-engine/fonts/AbrilFatface-Regular.ttf',
        import.meta.url
      ).href,
    },
  ],
  'Pacifico-Regular': [
    {
      url: new URL(
        '../../../../apps/mobile/modules/trimo-engine/fonts/Pacifico-Regular.ttf',
        import.meta.url
      ).href,
    },
  ],
  'Lobster-Regular': [
    {
      url: new URL(
        '../../../../apps/mobile/modules/trimo-engine/fonts/Lobster-Regular.ttf',
        import.meta.url
      ).href,
    },
  ],
  'PermanentMarker-Regular': [
    {
      url: new URL(
        '../../../../apps/mobile/modules/trimo-engine/fonts/PermanentMarker-Regular.ttf',
        import.meta.url
      ).href,
    },
  ],
  'SpaceMono-Bold': [
    {
      url: new URL(
        '../../../../apps/mobile/modules/trimo-engine/fonts/SpaceMono-Bold.ttf',
        import.meta.url
      ).href,
    },
  ],
}

export const loadTextFonts = async (fonts: FontFaceSet) => {
  const results = await Promise.all(
    Object.entries(TEXT_FONT_FILES).map(async ([id, files]) => {
      const faces = await Promise.all(
        files.map((file) =>
          new FontFace(
            familyName(id),
            `url(${JSON.stringify(file.url)})`,
            file.unicodeRange ? { unicodeRange: file.unicodeRange } : {}
          )
            .load()
            .then(
              (face) => face,
              () => null
            )
        )
      )
      if (faces.some((face) => face === null)) return null
      faces.forEach((face) => fonts.add(face!))
      return id
    })
  )
  return new Set(results.filter((id) => id !== null))
}

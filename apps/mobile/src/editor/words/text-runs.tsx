import { type TextOverlay, textRuns } from '@trimo/core'
import { Text } from 'react-native'
import { fontFace } from '../text/fonts'

export function TextRuns({
  text,
  fontSize,
}: {
  text: TextOverlay
  fontSize: number
}) {
  if (!text.spans?.length) return text.text
  return textRuns(text.text, text.spans).map((run) =>
    run.style.font || run.style.sizeScale ? (
      <Text
        key={run.start}
        style={[
          run.style.font ? fontFace(run.style.font) : null,
          run.style.sizeScale
            ? { fontSize: fontSize * run.style.sizeScale }
            : null,
        ]}
      >
        {run.text}
      </Text>
    ) : (
      run.text
    )
  )
}

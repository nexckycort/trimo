import { type TextOverlay, textRuns } from '@trimo/core'
import { FontText } from '../text/font-text'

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
      <FontText
        key={run.start}
        font={run.style.font ?? text.font}
        style={
          run.style.sizeScale
            ? { fontSize: fontSize * run.style.sizeScale }
            : null
        }
      >
        {run.text}
      </FontText>
    ) : (
      run.text
    )
  )
}

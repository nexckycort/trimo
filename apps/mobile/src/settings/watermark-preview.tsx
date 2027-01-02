import { Canvas, Shadow, Text, useFont } from '@shopify/react-native-skia'
import { type WatermarkPlace, watermarkBox } from '@trimo/core'
import { media, Radius, Spacing } from '@trimo/theme'
import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { MARK } from '@/export/branding'
import { strings } from '@/i18n/strings'
import { reportError } from '@/lib/nexo'
import { listProjects } from '@/lib/project-storage'
import { Cover } from '@/projects/project-card'
import type { ProjectRow } from '@/projects/project-list'

export function WatermarkPreview({ edge, side }: WatermarkPlace) {
  const project = useLatestProject()
  const canvas = project?.canvas ?? PORTRAIT
  const scale = Math.min(MAX_WIDTH / canvas.width, MAX_HEIGHT / canvas.height)
  const box = watermarkBox(canvas, { edge, side })
  const size = box.height * scale
  const font = useFont(MARK, size)
  return (
    <View
      accessible
      accessibilityRole='image'
      accessibilityLabel={`${strings.branding.preview}, ${strings.branding.corners[edge][side]}`}
      style={[
        styles.frame,
        { width: canvas.width * scale, height: canvas.height * scale },
      ]}
    >
      {project?.coverUri ? (
        <Cover uri={project.coverUri} timeUs={project.coverTimeUs} />
      ) : null}
      <Canvas style={StyleSheet.absoluteFill}>
        <Text
          text='T'
          font={font}
          color={media.foreground}
          x={box.x * scale}
          y={box.y * scale + size * MARK_ASCENT}
        >
          <Shadow
            dx={0}
            dy={size * 0.04}
            blur={size * 0.05}
            color={media.scrim}
          />
        </Text>
      </Canvas>
    </View>
  )
}

const useLatestProject = () => {
  const [project, setProject] = useState<ProjectRow>()
  useEffect(() => {
    void listProjects()
      .then((rows) => setProject(rows.find((row) => row.coverUri)))
      .catch((error: unknown) => reportError(error, { area: 'project-list' }))
  }, [])
  return project
}

const PORTRAIT = { width: 1080, height: 1920 }
const MAX_WIDTH = 280
const MAX_HEIGHT = 260
const MARK_ASCENT = 0.9

const styles = StyleSheet.create({
  frame: {
    alignSelf: 'center',
    marginTop: Spacing.xs,
    marginBottom: Spacing.lg,
    borderRadius: Radius.thumbnail,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: media.frame,
  },
})

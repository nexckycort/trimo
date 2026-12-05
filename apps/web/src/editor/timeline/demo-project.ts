import {
  addAudioClip,
  addFilterSegment,
  addMarkers,
  addOverlay,
  addText,
  type Asset,
  createProject,
  insertClips,
  type Project,
  setTransition,
} from '@trimo/core'

const video = (id: string, durationUs: number): Asset => ({
  id,
  uri: `opfs://demo/${id}.mp4`,
  kind: 'video',
  durationUs,
  width: 1920,
  height: 1080,
})

const audio = (id: string, durationUs: number): Asset => ({
  id,
  uri: `opfs://demo/${id}.m4a`,
  kind: 'audio',
  durationUs,
  width: 0,
  height: 0,
})

export const demoProject = (clipCount = 50): Project => {
  const clips = Array.from({ length: clipCount }, (_, index) => ({
    clipId: `clip-${index}`,
    asset: video(`video-${index}`, (2 + ((index * 7) % 9)) * 1_000_000),
  }))
  const withClips = insertClips(
    createProject({ id: 'demo', name: 'Demo', now: 0 }),
    clips,
    0
  )
  const withTransitions = withClips.clips
    .filter((_, index) => index % 6 === 2)
    .reduce(
      (project, clip) =>
        setTransition(project, clip.id, {
          kind: 'dissolve',
          durationUs: 500_000,
        }),
      withClips
    )
  const steps: ((project: Project) => Project)[] = [
    (project) =>
      addOverlay(
        project,
        video('overlay-a', 6_000_000),
        'overlay-a',
        4_000_000
      ),
    (project) =>
      addOverlay(
        project,
        video('overlay-b', 4_000_000),
        'overlay-b',
        30_000_000
      ),
    (project) =>
      addOverlay(
        project,
        video('overlay-c', 8_000_000),
        'overlay-c',
        32_000_000
      ),
    (project) => addAudioClip(project, audio('music', 120_000_000), 'music', 0),
    (project) =>
      addAudioClip(project, audio('voice', 20_000_000), 'voice', 60_000_000),
    (project) => addText(project, 'title', 1_000_000, 'Trimo'),
    (project) => addText(project, 'caption-a', 20_000_000, 'Hola'),
    (project) => addText(project, 'caption-b', 90_000_000, 'Adiós'),
    (project) => addFilterSegment(project, 'filter-a', 10_000_000, 'warm'),
    (project) => addFilterSegment(project, 'filter-b', 120_000_000, 'mono'),
    (project) =>
      addMarkers(
        project,
        [12, 24, 48, 96].map((seconds) => ({
          id: `marker-${seconds}`,
          timeUs: seconds * 1_000_000,
        }))
      ),
  ]
  return steps.reduce((project, step) => step(project), withTransitions)
}

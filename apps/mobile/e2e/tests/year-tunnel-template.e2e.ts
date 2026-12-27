import { yearTemplateTest } from './support/year-template.ts'

yearTemplateTest({
  title: 'the tunnel template flies the videos past the room',
  id: 'template-year-tunnel',
  scrub: 0.5,
  timecode: /^00:0[67] \//,
  changed: 0.04,
})

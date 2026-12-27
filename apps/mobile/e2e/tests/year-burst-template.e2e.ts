import { yearTemplateTest } from './support/year-template.ts'

yearTemplateTest({
  title: 'the burst template flies the pictures and then flashes them',
  id: 'template-year-burst',
  scrub: 0.75,
  timecode: /^00:(10|11) \//,
  changed: 0.2,
})

import { expect, test } from 'bun:test'
import {
  missingVoiceWindows,
  setAudioClipDuck,
  setAudioClipVoice,
} from './audio-cleanup.ts'
import { deleteAudioClip, addAudioClip } from './audio.ts'
import { type Asset, createProject, type Project } from './project.ts'
import {
  failedVoiceKeys,
  NO_VOICE_FAILURES,
  type VoiceFailures,
  voiceStatus,
  voiceSyncKey,
  withVoiceFailures,
} from './voice-status.ts'

test('voice status only counts failures for windows still in the project', () => {
  const voice = { assetId: 'voice', fromUs: 0, toUs: 1_000_000 }
  const failed = ['voice|0|1000000']
  expect(voiceStatus([voice], [])).toBe('listening')
  expect(voiceStatus([voice], failed)).toBe('failed')
  expect(voiceStatus([voice, { ...voice, toUs: 2_000_000 }], failed)).toBe(
    'listening'
  )
  expect(voiceStatus([], failed)).toBe('ready')
})

const audio = (id: string, durationUs: number): Asset => ({
  id,
  uri: `file:///${id}.m4a`,
  kind: 'audio',
  durationUs,
  width: 0,
  height: 0,
})

const ducking = (id: string, voices: readonly string[]) =>
  voices.reduce(
    (project, voice) =>
      setAudioClipVoice(
        addAudioClip(project, audio(voice, 4_000_000), voice, 1_000_000),
        voice,
        true
      ),
    setAudioClipDuck(
      addAudioClip(
        createProject({ id, name: id, now: 0 }),
        audio('song', 10_000_000),
        'music',
        0
      ),
      'music',
      {}
    )
  )

const status = (project: Project, failures: VoiceFailures) =>
  voiceStatus(
    missingVoiceWindows(project),
    failedVoiceKeys(failures, project.id)
  )

const failedIn = (project: Project) =>
  withVoiceFailures(NO_VOICE_FAILURES, project, missingVoiceWindows(project))

test('a window that could not be measured fails in its own project', () => {
  const project = ducking('a', ['take'])
  expect(status(project, NO_VOICE_FAILURES)).toBe('listening')
  expect(status(project, failedIn(project))).toBe('failed')
})

test('a failure in one project leaves a copy with the same windows listening', () => {
  const failures = failedIn(ducking('a', ['take']))
  const copy = ducking('b', ['take'])
  expect(status(copy, failures)).toBe('listening')
  expect(failedVoiceKeys(failures, copy.id)).toEqual([])
})

test('a failure is forgotten once its clip is deleted', () => {
  const project = ducking('a', ['take'])
  expect(status(deleteAudioClip(project, 'take'), failedIn(project))).toBe(
    'ready'
  )
})

test('recording a failure drops the ones whose window is gone', () => {
  const both = ducking('a', ['take', 'retake'])
  const first = withVoiceFailures(
    NO_VOICE_FAILURES,
    both,
    missingVoiceWindows(both).filter((window) => window.assetId === 'take')
  )
  expect(status(both, first)).toBe('listening')
  const alone = deleteAudioClip(both, 'take')
  const second = withVoiceFailures(first, alone, missingVoiceWindows(alone))
  expect(second.keys).toHaveLength(1)
  expect(status(alone, second)).toBe('failed')
})

test('failures from another project are replaced, not kept', () => {
  const next = ducking('b', ['take'])
  const failures = withVoiceFailures(
    failedIn(ducking('a', ['old'])),
    next,
    missingVoiceWindows(next)
  )
  expect(failures).toEqual({ projectId: 'b', keys: ['take|0|4000000'] })
})

test('a copy with the same windows is measured again', () => {
  const project = ducking('a', ['take'])
  const copy = ducking('b', ['take'])
  expect(missingVoiceWindows(copy)).toEqual(missingVoiceWindows(project))
  expect(voiceSyncKey(copy)).not.toBe(voiceSyncKey(project))
})

test('the same project with the same windows is not measured twice', () => {
  const project = ducking('a', ['take', 'retake'])
  expect(voiceSyncKey({ ...project, name: 'renamed' })).toBe(
    voiceSyncKey(project)
  )
  expect(voiceSyncKey(deleteAudioClip(project, 'take'))).not.toBe(
    voiceSyncKey(project)
  )
})

test('a project with nothing to measure has no sync key', () => {
  expect(voiceSyncKey(createProject({ id: 'a', name: 'a', now: 0 }))).toBe('')
})

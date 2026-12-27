import { expect, test } from 'bun:test'
import { emailLooksValid, feedbackPayload } from './feedback-form.ts'

test('needs a message', () => {
  expect(feedbackPayload({ message: '', email: '' })).toBeNull()
  expect(feedbackPayload({ message: '  \n ', email: '' })).toBeNull()
})

test('sends the trimmed message without an email when it is empty', () => {
  expect(
    feedbackPayload({ message: '  Add speed ramps ', email: ' ' })
  ).toEqual({ message: 'Add speed ramps' })
})

test('includes a valid email', () => {
  expect(
    feedbackPayload({ message: 'Crash on export', email: ' ana@mail.com ' })
  ).toEqual({ message: 'Crash on export', email: 'ana@mail.com' })
})

test('holds back an email that does not look like one', () => {
  expect(feedbackPayload({ message: 'Crash', email: 'ana@mail' })).toBeNull()
  expect(emailLooksValid('ana@mail')).toBe(false)
  expect(emailLooksValid('')).toBe(true)
  expect(emailLooksValid('ana@mail.com')).toBe(true)
})

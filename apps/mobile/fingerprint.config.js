const { readFileSync } = require('node:fs')
const { join } = require('node:path')

const majorVersion = readFileSync(
  join(__dirname, 'app.config.ts'),
  'utf8'
).match(/^ {2}version: '(\d+)\.\d+\.\d+',$/m)?.[1]
if (!majorVersion)
  throw new Error(
    'fingerprint.config.js could not read the version from app.config.ts'
  )

/** @type {import('expo/fingerprint').Config} */
module.exports = {
  extraSources: [
    { type: 'contents', id: 'appMajorVersion', contents: majorVersion },
  ],
}

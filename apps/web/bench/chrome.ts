export const executablePath = process.env.TRIMO_CHROMIUM_PATH
if (!executablePath)
  throw new Error(
    "Set TRIMO_CHROMIUM_PATH to a system Chrome: Playwright's Chromium can't decode H.264"
  )

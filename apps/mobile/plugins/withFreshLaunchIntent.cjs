const { withMainActivity } = require('expo/config-plugins')

const RESET = `if (savedInstanceState != null || intent.flags and android.content.Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0)
      intent = android.content.Intent(android.content.Intent.ACTION_MAIN)`

// Android hands a restored activity its first intent again, which would repeat a share or an import.
module.exports = (config) =>
  withMainActivity(config, (mod) => {
    const create = 'super.onCreate(null)'
    if (mod.modResults.contents.includes(RESET)) return mod
    if (!mod.modResults.contents.includes(create))
      throw new Error(`withFreshLaunchIntent: ${create} not found`)
    mod.modResults.contents = mod.modResults.contents.replace(
      create,
      `${RESET}\n    ${create}`
    )
    return mod
  })

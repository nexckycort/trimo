const {
  withAppBuildGradle,
  withMainApplication,
} = require('expo/config-plugins')

const withUncompressedFonts = (config) =>
  withAppBuildGradle(config, (mod) => {
    const declaration = "noCompress += ['ttf', 'otf']"
    if (!mod.modResults.contents.includes(declaration))
      mod.modResults.contents = mod.modResults.contents.replace(
        /androidResources \{\n/,
        (match) => `${match}        ${declaration}\n`
      )
    return mod
  })

const withWorkspaceBundleInputs = (config) =>
  withAppBuildGradle(config, (mod) => {
    const inputs = `tasks.withType(com.facebook.react.tasks.BundleHermesCTask).configureEach {
    inputs.files(fileTree(rootProject.file('../node_modules/@trimo')) {
        include '*/src/**', '*/package.json'
        exclude '**/*.test.ts', '**/*.test-support.ts'
    })
}`
    if (!mod.modResults.contents.includes(inputs))
      mod.modResults.contents += `\n${inputs}\n`
    return mod
  })

const withEarlyReactHostStart = (config) =>
  withMainApplication(config, (mod) => {
    const lifecycle = 'ApplicationLifecycleDispatcher.onApplicationCreate(this)'
    const start = 'reactHost.start()'
    if (mod.modResults.contents.includes(start)) return mod
    if (!mod.modResults.contents.includes(lifecycle))
      throw new Error(`withEarlyReactHostStart: ${lifecycle} not found`)
    mod.modResults.contents = mod.modResults.contents.replace(
      lifecycle,
      `${lifecycle}\n    ${start}`
    )
    return mod
  })

module.exports = (config) =>
  withEarlyReactHostStart(
    withWorkspaceBundleInputs(withUncompressedFonts(config))
  )

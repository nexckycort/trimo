const { join } = require('node:path')
const { getDefaultConfig } = require('expo/metro-config')

const config = getDefaultConfig(__dirname)
config.resolver.unstable_conditionNames = ['react-native', 'require', 'import']
config.transformer.getTransformOptions = async () => ({
  transform: { experimentalImportSupport: true, inlineRequires: true },
})
config.resolver.blockList = [
  config.resolver.blockList,
  new RegExp(`^${join(__dirname, 'e2e')}/.*`),
]
  .flat()
  .filter(Boolean)

module.exports = config

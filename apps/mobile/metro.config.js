const { getDefaultConfig } = require('expo/metro-config')

const config = getDefaultConfig(__dirname)
const getPolyfills = config.serializer.getPolyfills
config.serializer.getPolyfills = (options) => [
  ...getPolyfills(options),
  require.resolve('./profile-polyfill.js'),
]

module.exports = config

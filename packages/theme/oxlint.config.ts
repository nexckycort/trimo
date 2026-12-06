import base from '../../.oxlintrc.json' with { type: 'json' }

export default {
  extends: [base],
  jsPlugins: [
    { name: 'trimo', specifier: '../../scripts/lint/no-comments.js' },
    { name: 'trimo-style', specifier: '../../scripts/lint/trimo-style.js' },
    {
      name: 'trimo-colors',
      specifier: '../../scripts/lint/no-hard-coded-colors.js',
    },
  ],
  rules: {
    'trimo/no-comments': 'error',
    'trimo-style/no-import-alias': 'error',
    'trimo-style/no-namespace-import': 'error',
    'trimo-style/no-import-type-expression': 'error',
    'trimo-style/worklet-uses-declared-helpers': 'error',
    'trimo-style/no-json-parse-cast': 'error',
    'trimo-colors/no-hard-coded-colors': 'error',
  },
  overrides: [
    {
      files: ['src/index.ts'],
      rules: { 'trimo-colors/no-hard-coded-colors': 'off' },
    },
  ],
}

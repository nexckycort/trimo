import base from '../../../.oxlintrc.json' with { type: 'json' }

export default {
  extends: [base],
  jsPlugins: [
    { name: 'trimo', specifier: '../../../scripts/lint/no-comments.js' },
    { name: 'trimo-style', specifier: '../../../scripts/lint/trimo-style.js' },
  ],
  rules: {
    'trimo/no-comments': 'error',
    'trimo-style/no-import-alias': 'error',
    'trimo-style/no-namespace-import': 'error',
    'trimo-style/no-import-type-expression': 'error',
    'trimo-style/worklet-uses-declared-helpers': 'error',
    'trimo-style/no-json-parse-cast': 'error',
    'no-await-in-loop': 'off',
  },
}

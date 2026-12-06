import base from '../../../.oxlintrc.json' with { type: 'json' }

export default {
  extends: [base],
  jsPlugins: [
    { name: 'trimo', specifier: '../../../scripts/lint/no-comments.js' },
  ],
  rules: { 'trimo/no-comments': 'error', 'no-await-in-loop': 'off' },
}

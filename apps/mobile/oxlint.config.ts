import reactDoctor from 'eslint-plugin-react-doctor'
import base from '../../.oxlintrc.json' with { type: 'json' }

const { recommended, 'react-native': reactNative } = reactDoctor.configs

export default {
  extends: [base],
  plugins: ['eslint', 'oxc', 'react', 'unicorn', 'typescript', 'import'],
  jsPlugins: [
    { name: 'react-doctor', specifier: 'eslint-plugin-react-doctor' },
    { name: 'trimo', specifier: '../../scripts/lint/no-comments.js' },
  ],
  settings: {
    'react-doctor': {
      portedRuleMode: 'curated',
      capabilities: ['expo', 'react-native', 'react-compiler', 'reanimated'],
    },
  },
  rules: {
    ...recommended.rules,
    ...reactNative.rules,
    'eslint/no-console': 'warn',
    'import/no-cycle': ['error', { ignoreTypes: true }],
    'trimo/no-comments': 'error',
    'react/jsx-no-constructed-context-values': 'off',
    'react/no-array-index-key': 'off',
    'react/style-prop-object': ['warn', { allow: ['StatusBar'] }],
    'eslint/no-restricted-properties': [
      'error',
      ...['toSorted', 'toReversed', 'toSpliced'].map((property) => ({
        property,
        message: "Hermes doesn't implement it.",
      })),
    ],
    'unicorn/no-array-sort': 'off',
    'unicorn/no-array-reverse': 'off',
  },
}

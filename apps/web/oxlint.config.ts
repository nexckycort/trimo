import reactDoctor from 'eslint-plugin-react-doctor'
import base from '../../.oxlintrc.json' with { type: 'json' }

export default {
  extends: [base],
  ignorePatterns: ['src/routeTree.gen.ts'],
  plugins: ['eslint', 'oxc', 'react', 'unicorn', 'typescript', 'import'],
  jsPlugins: [
    { name: 'react-doctor', specifier: 'eslint-plugin-react-doctor' },
    { name: 'trimo', specifier: '../../scripts/lint/no-comments.js' },
    { name: 'trimo-style', specifier: '../../scripts/lint/trimo-style.js' },
    {
      name: 'trimo-colors',
      specifier: '../../scripts/lint/no-hard-coded-colors.js',
    },
  ],
  settings: {
    'react-doctor': {
      portedRuleMode: 'curated',
      capabilities: ['react-compiler'],
    },
  },
  overrides: [
    {
      files: [
        '**/src/editor/canvas/canvas-panel.tsx',
        '**/src/editor/canvas/custom-color.tsx',
        '**/src/editor/filters/filter-swatch.tsx',
        '**/src/editor/look/chroma-panel.tsx',
      ],
      rules: { 'trimo-colors/no-hard-coded-colors': 'off' },
    },
    {
      files: ['demo/**'],
      rules: { 'react-doctor/async-await-in-loop': 'off' },
    },
    {
      files: ['bench/**', 'e2e/**', 'demo/**'],
      rules: { 'eslint/no-console': 'off', 'eslint/no-await-in-loop': 'off' },
    },
  ],
  rules: {
    ...reactDoctor.configs.recommended.rules,
    'react-doctor/no-unguarded-browser-global-at-module-scope': 'off',
    'import/no-unassigned-import': ['warn', { allow: ['**/*.css'] }],
    'eslint/no-console': 'warn',
    'import/no-cycle': ['error', { ignoreTypes: true }],
    'trimo/no-comments': 'error',
    'trimo-style/no-import-alias': 'error',
    'trimo-style/no-namespace-import': 'error',
    'trimo-style/no-import-type-expression': 'error',
    'trimo-style/worklet-uses-declared-helpers': 'error',
    'trimo-style/no-json-parse-cast': 'error',
    'trimo-colors/no-hard-coded-colors': 'error',
  },
}

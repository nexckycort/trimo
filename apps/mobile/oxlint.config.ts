import reactDoctor from 'eslint-plugin-react-doctor'
import base from '../../.oxlintrc.json' with { type: 'json' }

const { recommended, 'react-native': reactNative } = reactDoctor.configs

export default {
  extends: [base],
  ignorePatterns: ['e2e/**'],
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
      capabilities: ['expo', 'react-native', 'react-compiler', 'reanimated'],
    },
  },
  rules: {
    ...recommended.rules,
    ...reactNative.rules,
    'eslint/no-console': 'warn',
    'import/no-cycle': ['error', { ignoreTypes: true }],
    'trimo/no-comments': 'error',
    'trimo-style/no-import-alias': 'error',
    'trimo-style/no-namespace-import': 'error',
    'trimo-style/no-import-type-expression': 'error',
    'trimo-style/worklet-uses-declared-helpers': 'error',
    'trimo-style/no-json-parse-cast': 'error',
    'trimo-colors/no-hard-coded-colors': 'error',
    'react/jsx-no-constructed-context-values': 'off',
    'react/no-array-index-key': 'off',
    'react/style-prop-object': ['warn', { allow: ['StatusBar'] }],
  },
  overrides: [
    {
      files: [
        '**/app.config.ts',
        '**/*.test.ts',
        '**/src/brand/add-color-dialog.tsx',
        '**/src/brand/brand-sections.ts',
        '**/src/brand/swatch-row.tsx',
        '**/src/components/ui/color-picker.tsx',
        '**/src/editor/canvas/canvas-panel.tsx',
        '**/src/editor/filters/filter-swatch.tsx',
        '**/src/editor/look/chroma-panel.tsx',
        '**/src/editor/social/social-preview-overlay.tsx',
        '**/src/editor/text/text-colors.ts',
        '**/src/editor/text/text-style-panel.tsx',
        '**/src/editor/text/templates-panel.tsx',
        '**/src/editor/transitions/transition-preview.tsx',
      ],
      rules: { 'trimo-colors/no-hard-coded-colors': 'off' },
    },
  ],
}

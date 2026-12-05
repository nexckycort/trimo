import { themes } from '@trimo/theme'
import plugin from 'tailwindcss/plugin'
import { cssVariables } from './css-variables.ts'

const light = { ...cssVariables(themes.light), colorScheme: 'light' }
const dark = { ...cssVariables(themes.dark), colorScheme: 'dark' }

export default plugin(
  (api) =>
    api.addBase({
      ':root': light,
      '@media (prefers-color-scheme: dark)': { ':root:not(.light)': dark },
      ':root.dark': dark,
    }),
  {
    theme: {
      extend: {
        colors: Object.fromEntries(
          Object.keys(cssVariables(themes.light)).map((variable) => [
            variable.slice(2),
            `var(${variable})`,
          ])
        ),
      },
    },
  }
)

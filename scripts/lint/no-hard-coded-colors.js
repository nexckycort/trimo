const COLOR = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?)\(/i

const check = (context, node, text) => {
  if (typeof text === 'string' && COLOR.test(text))
    context.report({
      node,
      message:
        'No hard-coded colors: use a token from apps/mobile/src/constants/theme.ts (useColors / createStyles), so themes stay in one place.',
    })
}

export default {
  meta: { name: 'trimo-colors' },
  rules: {
    'no-hard-coded-colors': {
      meta: {
        type: 'suggestion',
        docs: {
          description:
            'Bans color literals outside the theme file and the content-color files allowed in oxlint.config.ts.',
        },
      },
      create(context) {
        return {
          Literal: (node) => check(context, node, node.value),
          TemplateElement: (node) => check(context, node, node.value.raw),
        }
      },
    },
  },
}

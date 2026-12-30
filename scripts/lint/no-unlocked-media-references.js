const encoders = new Set([
  'encodeProject',
  'encodeTemplate',
  'encodeLookPresets',
])

const referencePaths = new Set([
  'projectPath',
  'templatePath',
  'checkpointPath',
])
const isReferencePath = (node) =>
  node?.name === 'LOOK_PRESETS_PATH' ||
  (node?.type === 'CallExpression' && referencePaths.has(node.callee.name))

const containsReference = (node) => {
  if (!node) return false
  switch (node.type) {
    case 'CallExpression':
      return (
        encoders.has(node.callee.name) || node.arguments.some(containsReference)
      )
    case 'ObjectExpression':
      return node.properties.some((property) =>
        containsReference(property.value)
      )
    case 'ArrayExpression':
      return node.elements.some(containsReference)
    default:
      return false
  }
}

export default {
  meta: { name: 'trimo-storage' },
  rules: {
    'no-unlocked-media-references': {
      meta: { type: 'problem', schema: [] },
      create(context) {
        return {
          CallExpression(node) {
            if (
              node.callee.name !== 'writeText' &&
              node.callee.name !== 'writeFile'
            )
              return
            if (
              !isReferencePath(node.arguments[0]) &&
              !containsReference(node.arguments[1])
            )
              return
            context.report({
              node,
              message:
                'Persist media references through writeMediaReferences so cleanup cannot interleave with the write.',
            })
          },
        }
      },
    },
  },
}

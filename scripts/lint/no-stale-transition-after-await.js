const phaseKeys = new Set(['status', 'phase', 'tag'])

const isPhaseRead = (node) =>
  node?.type === 'MemberExpression' &&
  !node.computed &&
  phaseKeys.has(node.property.name) &&
  node.object.type === 'CallExpression' &&
  node.object.callee.type === 'Identifier' &&
  node.object.callee.name === 'get'

const returns = (node) =>
  node?.type === 'ReturnStatement' || returnsBlock(node)

const returnsBlock = (node) =>
  node?.type === 'BlockStatement' && node.body.at(-1)?.type === 'ReturnStatement'

const checksPhase = (node, name, phase) =>
  node?.type === 'LogicalExpression' && node.operator === '||'
    ? checksPhase(node.left, name, phase) || checksPhase(node.right, name, phase)
    : node?.type === 'BinaryExpression' &&
      node.operator === '!==' &&
      ((isPhaseRead(node.left) && node.left.property.name === phase && node.right.name === name) ||
        (isPhaseRead(node.right) && node.right.property.name === phase && node.left.name === name))

const isAwait = (node) => node?.type === 'AwaitExpression'

export default {
  meta: { name: 'trimo-transitions' },
  rules: {
    'no-stale-transition-after-await': {
      meta: { type: 'suggestion', schema: [] },
      create(context) {
        return {
          BlockStatement(block) {
            const captured = new Map()
            const stale = new Set()
            for (const statement of block.body) {
              if (statement.type === 'VariableDeclaration' && statement.kind === 'const') {
                for (const decl of statement.declarations) {
                  if (decl.id.type === 'Identifier' && isPhaseRead(decl.init))
                    captured.set(decl.id.name, decl.init.property.name)
                }
              }
              if (
                isAwait(statement.expression) ||
                statement.declarations?.some((decl) => isAwait(decl.init))
              )
                for (const name of captured.keys()) stale.add(name)
              if (statement.type === 'IfStatement' && returns(statement.consequent))
                for (const name of stale)
                  if (checksPhase(statement.test, name, captured.get(name))) stale.delete(name)
              const call = statement.expression ?? statement.argument
              if (
                call?.type !== 'CallExpression' ||
                call.callee.type !== 'Identifier' ||
                call.callee.name !== 'set' ||
                call.arguments[0]?.type !== 'ObjectExpression'
              )
                continue
              for (const prop of call.arguments[0].properties) {
                if (prop.type !== 'Property' || prop.computed) continue
                const value = prop.value
                const phase = prop.key.name ?? prop.key.value
                for (const name of stale) {
                  if (phase !== captured.get(name)) continue
                  const test = value.test
                  if (
                    value.name === name ||
                    (test?.type === 'BinaryExpression' &&
                      (test.left.name === name || test.right.name === name))
                  )
                    context.report({
                      node: value,
                      message:
                        'Revalidate the phase after await before setting it. Check the attempt identity when another run can reach the same phase.',
                    })
                }
              }
            }
          },
        }
      },
    },
  },
}

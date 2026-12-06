const NAMESPACE_IMPORT_ALLOWED = /^(?:expo-|@expo\/|node:)/

const isWorklet = (fn) =>
  fn.body?.type === 'BlockStatement' &&
  fn.body.body.some((statement) => statement.directive === 'worklet')

const topLevelFunctions = (program) =>
  program.body.flatMap((statement) => {
    const declaration =
      statement.type === 'ExportNamedDeclaration'
        ? statement.declaration
        : statement
    if (declaration?.type === 'FunctionDeclaration') return [declaration]
    if (declaration?.type !== 'VariableDeclaration') return []
    return declaration.declarations
      .map((declarator) => declarator.init)
      .filter(
        (init) =>
          init?.type === 'ArrowFunctionExpression' ||
          init?.type === 'FunctionExpression'
      )
  })

const laterConsts = (program) =>
  new Map(
    program.body.flatMap((statement) => {
      const declaration =
        statement.type === 'ExportNamedDeclaration'
          ? statement.declaration
          : statement
      if (declaration?.type !== 'VariableDeclaration') return []
      return declaration.declarations
        .filter((declarator) => declarator.id.type === 'Identifier')
        .map((declarator) => [declarator.id.name, declarator.start])
    })
  )

const isPropertyName = (identifier) =>
  (identifier.parent?.type === 'MemberExpression' &&
    identifier.parent.property === identifier &&
    !identifier.parent.computed) ||
  (identifier.parent?.type === 'Property' &&
    identifier.parent.key === identifier &&
    !identifier.parent.computed &&
    !identifier.parent.shorthand)

const identifiersIn = (node, found = []) => {
  if (!node || typeof node.type !== 'string') return found
  if (node.type === 'Identifier' && !isPropertyName(node)) found.push(node)
  for (const [key, value] of Object.entries(node)) {
    if (key === 'parent') continue
    if (Array.isArray(value))
      value.forEach((child) => identifiersIn(child, found))
    else if (value && typeof value === 'object') identifiersIn(value, found)
  }
  return found
}

export default {
  meta: { name: 'trimo-style' },
  rules: {
    'no-import-alias': {
      meta: {
        type: 'suggestion',
        docs: { description: 'Bans renamed imports (`import { a as b }`).' },
      },
      create: (context) => ({
        ImportSpecifier(node) {
          const imported = node.imported.name ?? node.imported.value
          if (imported !== node.local.name)
            context.report({
              node,
              message: `Don't alias imports: use \`${imported}\` as exported. Only a genuine type-name collision may be aliased, with an oxlint-disable and its reason.`,
            })
        },
      }),
    },
    'no-namespace-import': {
      meta: {
        type: 'suggestion',
        docs: {
          description:
            'Bans `import * as X` except for Expo SDK and node: modules.',
        },
      },
      create: (context) => ({
        ImportNamespaceSpecifier(node) {
          if (!NAMESPACE_IMPORT_ALLOWED.test(node.parent.source.value))
            context.report({
              node,
              message:
                'No star imports: import the names you use (`import { Effect, Schema } from "effect"`). Only Expo SDK and node: modules may be star-imported.',
            })
        },
      }),
    },
    'no-import-type-expression': {
      meta: {
        type: 'suggestion',
        docs: { description: "Bans type-position `import('...')` references." },
      },
      create: (context) => ({
        TSImportType(node) {
          context.report({
            node,
            message:
              "Use an `import type` at the top of the file instead of `import('...')` in a type.",
          })
        },
      }),
    },
    'no-json-parse-cast': {
      meta: {
        type: 'problem',
        docs: {
          description:
            'Bans `JSON.parse(...) as T`: decode untrusted JSON with Effect Schema.',
        },
      },
      create: (context) => ({
        TSAsExpression(node) {
          const call = node.expression
          if (
            call.type === 'CallExpression' &&
            call.callee.type === 'MemberExpression' &&
            call.callee.object.name === 'JSON' &&
            call.callee.property.name === 'parse'
          )
            context.report({
              node,
              message:
                'Decode JSON with an Effect Schema (`Schema.decodeUnknown`), never cast `JSON.parse`.',
            })
        },
      }),
    },
    'worklet-uses-declared-helpers': {
      meta: {
        type: 'problem',
        docs: {
          description:
            'A module-level worklet captures its closure when defined: a const it calls must be declared above it.',
        },
      },
      create: (context) => ({
        Program(program) {
          const consts = laterConsts(program)
          topLevelFunctions(program)
            .filter(isWorklet)
            .forEach((worklet) =>
              identifiersIn(worklet.body)
                .filter(
                  (identifier) =>
                    (consts.get(identifier.name) ?? -1) > worklet.end
                )
                .forEach((identifier) =>
                  context.report({
                    node: identifier,
                    message: `\`${identifier.name}\` is declared below this worklet, so it is undefined on the UI thread. Move it above.`,
                  })
                )
            )
        },
      }),
    },
  },
}

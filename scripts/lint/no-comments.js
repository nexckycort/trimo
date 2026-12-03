import { readFileSync } from 'node:fs'
import { relative, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '../..')
const baseline = process.env.COMMENTS_BASELINE_OFF
  ? {}
  : JSON.parse(readFileSync(resolve(root, 'comments-baseline.json'), 'utf8'))

const DIRECTIVE =
  /^\s*(?:oxlint-|eslint-|@ts-expect-error|@ts-ignore|@ts-nocheck|global\s|<reference\s)/
const JSDOC_TYPES =
  /^\*(?:\s*\*?\s*@(?:type|param|returns|typedef|template)\b[^\n]*)+\s*$/

const isAllowed = (comment, filename) =>
  comment.type === 'Shebang' ||
  DIRECTIVE.test(comment.value) ||
  (/\.[cm]?js$/.test(filename) &&
    comment.type === 'Block' &&
    JSDOC_TYPES.test(comment.value.replaceAll(/\n\s*/g, '\n')))

export default {
  meta: { name: 'trimo' },
  rules: {
    'no-comments': {
      meta: {
        type: 'suggestion',
        docs: {
          description:
            'Bans code comments beyond the per-file counts in comments-baseline.json.',
        },
      },
      create(context) {
        return {
          Program(node) {
            const file = relative(root, context.filename)
            const comments = context.sourceCode
              .getAllComments()
              .filter((comment) => !isAllowed(comment, file))
            const allowed = baseline[file] ?? 0
            if (comments.length > allowed) {
              comments.forEach((comment) =>
                context.report({
                  node: comment,
                  message:
                    allowed === 0
                      ? 'No code comments. Delete it; a why the code can\'t express needs its file\'s count raised in comments-baseline.json (see AGENTS.md, "Comments").'
                      : `No new code comments: comments-baseline.json allows ${allowed} here, the file has ${comments.length}.`,
                })
              )
              return
            }
            if (comments.length < allowed)
              context.report({
                node,
                message: `Comments went down to ${comments.length}: lower "${file}" in comments-baseline.json so they can't come back.`,
              })
          },
        }
      },
    },
  },
}

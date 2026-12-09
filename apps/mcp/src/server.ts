import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js'

export const createMcpServer = async () => {
  const server = new Server(
    { name: 'trimo-mcp', version: '0.1.0' },
    {
      capabilities: { tools: {} },
      instructions:
        'Call connect first. Times are integer microseconds. After importing, refer to media by assetId. Prefer apply_edits or set_timeline for more than one change: each call is one undo step. Edits return the new revision; pass ifRevision to detect user changes.',
    }
  )
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: [] }))
  server.setRequestHandler(CallToolRequestSchema, async () => ({
    isError: true,
    content: [
      {
        type: 'text',
        text: JSON.stringify({
          error: { code: 'not_connected', message: 'No editor is connected' },
        }),
      },
    ],
  }))
  await server.connect(new StdioServerTransport())
  return server
}

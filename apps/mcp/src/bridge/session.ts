import type { WebSocket } from 'ws'

export const createSession = (getController: () => WebSocket | undefined) => ({
  call: async (command: string, params: unknown) => {
    const controller = getController()
    if (!controller) throw new Error('not_connected')
    controller.send(
      JSON.stringify({
        type: 'request',
        id: crypto.randomUUID(),
        command,
        params,
      })
    )
    throw new Error('editor_disconnected')
  },
})

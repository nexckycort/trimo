export const enWebAgent = {
  webAgent: {
    connect: 'Connect agent',
    consentTitle: 'Connect an AI agent?',
    consentBody:
      'A program on this computer is asking to read your Trimo projects and media. Continue only if you started it.',
    consentPermission:
      'Chrome may ask for permission to connect to apps on this device.',
    access: 'Agent permissions',
    editAccess: 'Allow edits',
    exportAccess: 'Allow exports',
    copyContext: 'Copy agent context',
    contextCopied: 'Agent context copied',
    contextCopyFailed: 'Could not copy agent context',
    agentEdits: 'Agent edits',
    recentBatches: 'Recent agent edits',
    revert: 'Revert',
    revertBlocked: 'Later edits changed the same items.',
    batchLabel: (count: number) => `${count} ${count === 1 ? 'edit' : 'edits'}`,
    confirm: 'Connect',
    codeLabel: 'Pairing code or link',
    codeInvalid: "That code isn't valid.",
    connecting: 'Connecting to the agent…',
    connected: 'Agent connected',
    reconnecting: 'Reconnecting…',
    reconnect: 'Reconnect',
    disconnect: 'Disconnect',
    blocked:
      'Chrome blocked the connection. Allow local network access for this site in the site settings, then reconnect.',
    replaced: 'The agent moved to another tab.',
    ended: 'The agent disconnected.',
    importing: (name: string) => `Receiving ${name}`,
    exporting: 'Exporting for the agent',
    sending: 'Sending the export',
  },
}

export type WebAgentStrings = typeof enWebAgent

export const fakeEditorHello = (token: string) => ({
  type: 'hello',
  v: 1,
  token,
  tabId: 'test',
  app: { version: 'test', commit: 'test' },
  commands: [],
})

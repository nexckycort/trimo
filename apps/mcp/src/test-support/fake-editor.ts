export const fakeEditorHello = (token: string) => ({
  type: 'hello',
  v: 1,
  token,
  app: { name: 'Trimo', tabId: 'test' },
  commands: [],
})

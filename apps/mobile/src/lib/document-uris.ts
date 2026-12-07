// iOS moves the app container to a new UUID on updates and reinstalls, so a saved absolute file URI goes stale.
const IOS_DOCUMENTS =
  /file:\/\/[^"\s]*?\/Data\/Application\/[0-9A-Fa-f-]{36}\/Documents\//g

export const rebaseDocumentUris = (text: string, documentUri: string) => {
  const documents = documentUri.endsWith('/') ? documentUri : `${documentUri}/`
  return text.replace(IOS_DOCUMENTS, documents)
}

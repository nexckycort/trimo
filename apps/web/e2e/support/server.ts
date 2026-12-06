export const serve = async (folder: string) => {
  const rules = parseHeaders(await Bun.file(`${folder}/_headers`).text())
  return Bun.serve({
    hostname: '127.0.0.1',
    port: 0,
    fetch: async (request) => {
      const path = new URL(request.url).pathname
      const file = Bun.file(`${folder}${path}`)
      const found = path !== '/' && (await file.exists())
      return new Response(found ? file : Bun.file(`${folder}/index.html`), {
        headers: rules
          .filter((rule) => rule.matches(path))
          .flatMap((rule) => rule.headers),
      })
    },
  })
}

const parseHeaders = (text: string) => {
  const rules: {
    matches: (path: string) => boolean
    headers: [string, string][]
  }[] = []
  text
    .split('\n')
    .filter((line) => line.trim())
    .forEach((line) => {
      const pattern = line.trim()
      const [name = '', ...value] = pattern.split(':')
      if (line.startsWith(' '))
        rules.at(-1)?.headers.push([name.trim(), value.join(':').trim()])
      if (!line.startsWith(' '))
        rules.push({
          matches: (path) =>
            pattern.endsWith('*')
              ? path.startsWith(pattern.slice(0, -1))
              : path === pattern,
          headers: [],
        })
    })
  return rules
}

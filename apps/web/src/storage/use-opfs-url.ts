import { useEffect, useState } from 'react'
import { readFile } from './opfs'

export const useOpfsUrl = (path: string | null, version: string | null) => {
  const key = path && `${path}#${version}`
  const [loaded, setLoaded] = useState<{ key: string; url: string } | null>(
    null
  )
  useEffect(() => {
    if (!key || !path) return undefined
    const state: { cancelled: boolean; url: string | null } = {
      cancelled: false,
      url: null,
    }
    void readFile(path).then((file) => {
      if (!file || state.cancelled) return
      state.url = URL.createObjectURL(file)
      setLoaded({ key, url: state.url })
    })
    return () => {
      state.cancelled = true
      if (state.url) URL.revokeObjectURL(state.url)
    }
  }, [key, path])
  return loaded?.key === key ? loaded.url : null
}

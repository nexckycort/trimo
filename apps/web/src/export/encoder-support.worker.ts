import type { ProbeRequest, ProbeResponse } from './encoder-support'

self.addEventListener('message', ({ data }: MessageEvent<ProbeRequest>) => {
  void check(data.probe).then((supported) =>
    self.postMessage({ id: data.id, supported } satisfies ProbeResponse, [])
  )
})

const check = (probe: ProbeRequest['probe']) => {
  if (probe.kind === 'video')
    return typeof VideoEncoder === 'undefined'
      ? Promise.resolve(false)
      : VideoEncoder.isConfigSupported(probe.config).then(
          (result) => result.supported === true,
          () => false
        )
  return typeof AudioEncoder === 'undefined'
    ? Promise.resolve(false)
    : AudioEncoder.isConfigSupported(probe.config).then(
        (result) => result.supported === true,
        () => false
      )
}

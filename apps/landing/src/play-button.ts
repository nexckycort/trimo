export const showPlaying = (button: HTMLButtonElement, playing: boolean) => {
  button.toggleAttribute('data-playing', playing)
  button.setAttribute('aria-label', playing ? 'Pausar' : 'Reproducir')
}

export const pauseOffscreen = (video: HTMLVideoElement) =>
  new IntersectionObserver(([entry]) => {
    if (!entry?.isIntersecting) video.pause()
  }).observe(video)

import { $ } from 'bun'
import {
  createBus,
  createFilter,
  createNoise,
  duck,
  echo,
  frequency,
  master,
  mix,
  play,
  RATE,
  reverb,
  saw,
  toWav,
} from './synth.ts'

const ASSETS = new URL('../../apps/mobile/assets/templates/', import.meta.url)

export const range = (from: number, to: number, step: number) =>
  Array.from(
    { length: Math.ceil((to - from) / step - 1e-6) },
    (_, index) => from + index * step
  )

export const createBand = (song: {
  beatS: number
  lengthS: number
  seed: number
  startS?: number
}) => {
  const at = (beat: number) =>
    Math.max(0, (song.startS ?? 0) + beat * song.beatS)
  const long = (beats: number) => beats * song.beatS
  const drums = createBus(song.lengthS)
  const synths = createBus(song.lengthS)
  const bells = createBus(song.lengthS)
  const effects = createBus(song.lengthS)
  const noise = createNoise(song.seed)

  const kick = (beat: number, gain = 0.95) =>
    play(drums, at(beat), 0.32, gain, 0, (time) => {
      const phase = 46 * time + (120 / 32) * (1 - Math.exp(-32 * time))
      return (
        Math.sin(2 * Math.PI * phase) * Math.exp(-time * 9) +
        noise() * 0.3 * Math.exp(-time * 400)
      )
    })

  const clap = (beat: number, gain = 0.5) => {
    const filter = createFilter()
    play(drums, at(beat), 0.25, gain, 0.05, (time) => {
      const burst = time < 0.03 ? 1 - (time % 0.01) * 70 : Math.exp(-time * 18)
      return filter(noise(), 1700, 0.7).band * burst * 1.6
    })
  }

  const hat = (beat: number, gain: number, decay = 55) => {
    const filter = createFilter()
    play(
      drums,
      at(beat),
      0.16,
      gain,
      beat % 1 === 0.5 ? 0.25 : -0.25,
      (time) => filter(noise(), 6200, 1).high * Math.exp(-time * decay)
    )
  }

  const chord = (
    beat: number,
    beats: number,
    notes: readonly number[],
    gain: number,
    cutoff: (progress: number) => number
  ) =>
    notes.forEach((note) =>
      [-1, 0, 1].forEach((side) => {
        const filter = createFilter()
        const pitch = frequency(note) * (1 + side * 0.006)
        const offset = Math.abs(noise())
        play(
          synths,
          at(beat),
          long(beats),
          gain / notes.length,
          side * 0.75,
          (time, progress) =>
            filter(saw(pitch * time + offset), cutoff(progress), 0.9).low *
            Math.min(1, time * 80)
        )
      })
    )

  const bass = (beat: number, beats: number, note: number, gain = 0.5) => {
    const filter = createFilter()
    const pitch = frequency(note)
    play(synths, at(beat), long(beats), gain, 0, (time) => {
      const body = Math.sin(2 * Math.PI * pitch * time) * 0.8
      return (
        body +
        filter(saw(pitch * time), 260 + 900 * Math.exp(-time * 14), 0.6).low *
          0.7
      )
    })
  }

  const bell = (
    beat: number,
    beats: number,
    note: number,
    gain: number,
    pan = 0
  ) => {
    const pitch = frequency(note)
    play(bells, at(beat), long(beats) + 0.5, gain, pan, (time) => {
      const shine = Math.sin(2 * Math.PI * pitch * 3.5 * time)
      return (
        Math.sin(
          2 * Math.PI * pitch * time + shine * 1.8 * Math.exp(-time * 9)
        ) *
        Math.exp(-time * 3.2) *
        Math.min(1, time * 400)
      )
    })
  }

  const riser = (beat: number, beats: number, gain: number) => {
    const filter = createFilter()
    play(
      effects,
      at(beat),
      long(beats),
      gain,
      0,
      (_, progress) =>
        filter(noise(), 300 + 5500 * progress ** 2, 0.35).band * progress ** 2
    )
  }

  const impact = (beat: number, gain: number) => {
    const filter = createFilter()
    play(effects, at(beat), 2.4, gain, 0, (time) => {
      const boom = Math.sin(
        2 * Math.PI * (34 * time + (60 / 9) * (1 - Math.exp(-9 * time)))
      )
      const crash = filter(noise(), 5200, 1.1).high
      return boom * Math.exp(-time * 2.6) + crash * 0.32 * Math.exp(-time * 2.4)
    })
  }

  const tick = (beat: number, gain: number, pitch = 1900) =>
    play(
      effects,
      at(beat),
      0.06,
      gain,
      0,
      (time) => Math.sin(2 * Math.PI * pitch * time) * Math.exp(-time * 90)
    )

  const rewind = (beat: number, beats: number, gain: number) => {
    const filter = createFilter()
    play(effects, at(beat), long(beats), gain, 0, (time, progress) => {
      const flutter =
        0.55 + 0.45 * Math.sin(2 * Math.PI * (9 + 14 * progress) * time)
      const squeal = saw((420 + 900 * progress) * time * (1 + progress)) * 0.12
      return (
        filter(noise() * 0.5 + squeal, 900 + 2600 * progress, 0.5).band *
        flutter
      )
    })
  }

  const sub = (beat: number, beats: number, note: number, gain: number) => {
    const pitch = frequency(note)
    play(synths, at(beat), long(beats), gain, 0, (time, progress) => {
      const phase = 2 * Math.PI * pitch * time
      return (
        (Math.sin(phase) +
          0.35 * Math.sin(2 * phase) +
          0.12 * Math.sin(3 * phase)) *
        Math.min(1, time * 25, (1 - progress) * 14)
      )
    })
  }

  const pad = (
    beat: number,
    beats: number,
    notes: readonly number[],
    gain: number,
    cutoff: (progress: number) => number
  ) =>
    notes.forEach((note) =>
      [-1, 1].forEach((side) => {
        const filter = createFilter()
        const pitch = frequency(note) * (1 + side * 0.004)
        const offset = Math.abs(noise())
        play(
          synths,
          at(beat),
          long(beats),
          gain / notes.length,
          side * 0.8,
          (time, progress) =>
            filter(saw(pitch * time + offset), cutoff(progress), 1).low *
            Math.min(1, time * 5, (1 - progress) * 10)
        )
      })
    )

  const organ = (beat: number, note: number, gain: number, pan = 0) => {
    const pitch = frequency(note)
    play(bells, at(beat), 0.7, gain, pan, (time) => {
      const phase = 2 * Math.PI * pitch * time
      return (
        (Math.sin(phase) +
          0.5 * Math.sin(2 * phase) +
          0.22 * Math.sin(3 * phase) +
          0.12 * Math.sin(6 * phase)) *
        Math.exp(-time * 5.5) *
        Math.min(1, time * 160)
      )
    })
  }

  const voice = (
    beat: number,
    beats: number,
    note: number,
    gain: number,
    pan = 0
  ) => {
    const formants = [
      { hz: 620, gain: 1 },
      { hz: 1080, gain: 0.55 },
      { hz: 2700, gain: 0.4 },
    ].map((formant) => ({ ...formant, filter: createFilter() }))
    const pitch = frequency(note)
    const state = { phase: 0 }
    play(bells, at(beat), long(beats), gain, pan, (time, progress) => {
      const vibrato =
        0.012 * Math.min(1, time * 3) * Math.sin(2 * Math.PI * 5.4 * time)
      state.phase +=
        (pitch * (1 + vibrato - 0.05 * Math.exp(-time * 28))) / RATE
      const source = saw(state.phase) + noise() * 0.06
      return (
        formants.reduce(
          (sum, { filter, hz, gain: level }) =>
            sum + filter(source, hz, 0.22).band * level * 0.17,
          0
        ) * Math.min(1, time * 16, (1 - progress) * 6)
      )
    })
  }

  const shutter = (beat: number, gain: number, pan = 0) => {
    const filter = createFilter()
    play(effects, at(beat), 0.09, gain, pan, (time) => {
      const second = time > 0.045 ? Math.exp(-(time - 0.045) * 130) : 0
      return (
        filter(noise(), 3400, 0.6).band * (Math.exp(-time * 150) + second * 0.7)
      )
    })
  }

  const drum = (beat: number, gain: number, pitch = 62) =>
    play(drums, at(beat), 0.7, gain, 0, (time) => {
      const phase = pitch * time + (pitch / 22) * (1 - Math.exp(-22 * time))
      return (
        Math.sin(2 * Math.PI * phase) * Math.exp(-time * 6) +
        noise() * 0.16 * Math.exp(-time * 90)
      )
    })

  const dust = (gain: number) =>
    play(effects, 0, song.lengthS, gain, 0, () => {
      const speck = noise()
      return speck * 0.05 + (Math.abs(noise()) > 0.9996 ? speck : 0)
    })

  const pump = (beats: readonly number[], depth: number) =>
    duck(synths, beats.map(at), depth)

  const save = async (
    name: string,
    levels: { drive: number; fadeS: number; echoBeats: number; room: number }
  ) => {
    echo(bells, long(levels.echoBeats), 0.32)
    const output = createBus(song.lengthS)
    const sends = createBus(song.lengthS)
    mix(sends, bells, 0.5)
    mix(sends, synths, 0.16)
    mix(sends, effects, 0.3)
    mix(output, drums, 0.85)
    mix(output, synths, 0.8)
    mix(output, bells, 0.85)
    mix(output, effects, 0.7)
    mix(output, reverb(sends), levels.room)
    master(output, levels.drive, levels.fadeS)
    const wav = `${process.env.TMPDIR ?? '/tmp'}/${name}.wav`
    await Bun.write(wav, toWav(output))
    await $`ffmpeg -loglevel error -y -i ${wav} -c:a aac -b:a 128k -movflags +faststart ${new URL(`${name}-music.m4a`, ASSETS).pathname}`
  }

  return {
    kick,
    clap,
    hat,
    chord,
    bass,
    bell,
    riser,
    impact,
    tick,
    rewind,
    sub,
    pad,
    organ,
    voice,
    shutter,
    drum,
    dust,
    pump,
    save,
    hiss: (beats: number, gain: number) =>
      play(effects, 0, long(beats), gain, 0, () => noise()),
  }
}

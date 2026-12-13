# Audio clean up: noise reduction, voice enhancement and ducking

Three per-clip tools that run on every platform with the same algorithm and the same constants. Engine timeline schema 9 carries them; the project file stays at version 3 because every new field is optional and a missing one means "off".

## Model

| Where                                  | Field                                                       | Meaning                                                                                                                                          |
| -------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Clip` (main track video), `AudioClip` | `noiseReduction?: 0..1`                                     | Noise reduction amount. Absent = 0.                                                                                                              |
| `Clip`, `AudioClip`                    | `enhanceVoice?: boolean`                                    | Fixed voice chain. Absent = off.                                                                                                                 |
| `AudioClip`                            | `duck?: { amountDb, attackUs, releaseUs }`                  | Lower this clip under voices. Absent = off. `amountDb` 3–30 (default 12), attack 20 ms–2 s (default 200 ms), release 50 ms–5 s (default 600 ms). |
| `AudioClip`                            | `voice?: boolean`                                           | The clip counts as a voice for other clips' ducking (voice-over recordings and extracted audio set it).                                          |
| `Project`                              | `voiceActivity?: Record<assetId, { fromUs, toUs, ranges }>` | Speech ranges in **source** time per asset, measured once.                                                                                       |

The setters in `packages/core/src/audio-cleanup.ts` drop a key when it returns to its default and return the same reference when nothing changed, like every other editing operation.

## Ducking

Voice sources are main-track video clips (volume above 0, not reversed, main track not muted) and audio clips with `voice: true` on an unmuted track. A clip never ducks for itself.

1. The editor measures a voice asset's audio once into 10 ms energy windows (the same measurer the rough-cut Silences tool uses: a worker with Mediabunny on the web, `measureAudioEnergy` on mobile) and stores the speech ranges in `project.voiceActivity`. `annotate` writes them without an undo step. A failed asset is remembered so it isn't retried in a loop, and the panel says so.
2. `speechRanges` is the complement of `silencesInSource` (-40 dBFS, 400 ms pause) with speech shorter than 150 ms dropped.
3. `toEngineTimeline` maps the source ranges through each voice clip's placement, trim and speed into timeline time, merges them, clips them to the ducked clip's span plus attack and release, and writes them as `audio[].duck.ranges`.
4. Playback and export only apply a gain: `1 - (1 - 10^(-amountDb/20)) * envelope`, where the envelope is a smoothstep that reaches full depth at the start of a range (look-ahead attack) and releases after its end. The gain is a pure function of the timeline frame, so seeking and export give the same result.

No voice analysis happens in the audio thread and nothing is detected live.

## Noise reduction

A zero-latency adaptive multiband downward expander, not FFT spectral gating.

- Five bands from cascaded 2nd-order Butterworth low-pass splits at 250, 1000, 3000 and 6000 Hz (a split at or above 0.45 of the sample rate is dropped). Each band is the residual of the previous split, so the bands sum back to the input exactly.
- Each band has a one-pole power detector on the mid signal (20 ms) and a noise floor tracked by a minimum follower: it drops at once and rises 4 dB per second. The first 60 ms only learn the floor.
- Every 32 frames each band's gain is computed: closed (full depth) when the band is at most 4 dB above its floor, open at 10 dB or more, linear in dB between. Depth is 24 dB times the amount. Gains smooth with a 5 ms attack and 150 ms release and are interpolated per sample, so the result does not depend on the caller's block size.

Why not spectral gating: an FFT needs a window of latency, an overlap-add buffer and a per-bin noise estimate, which is several times the cost on a low-end phone and has to match bit for bit in TypeScript, Swift and Kotlin without being able to compile the native ports on one machine. The expander is a handful of biquads and a few multiplies per sample per band.

Limits: it reduces steady noise (hiss, hum, fans, room tone) between and under speech by dimming the bands that are only noise. It does not remove noise that overlaps speech in the same band, and after a seek into the middle of speech the floor starts at the speech level, so it under-suppresses until the next pause.

## Enhance voice

A fixed chain, no parameters: high-pass 80 Hz (Q √½), presence peaking EQ at 3.2 kHz +3 dB (Q 0.9), then a linked-stereo peak compressor (threshold -18 dB, ratio 2:1, 6 dB soft knee, attack 10 ms, release 150 ms, +2 dB make-up). The constants live in `packages/web-audio/src/cleanup/params.ts` and are mirrored in `AudioCleanup.kt` and `AudioCleanupDSP.swift`.

## Order and where it runs

Per clip: noise reduction, then enhance voice, then volume, fades and crossfades multiplied by the duck gain.

| Platform                   | Cleanup                                                                                                                                                                                               | Duck gain                                               |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Web preview and playback   | `createCleanupChain` per lane source in the AudioWorklet (`packages/web-audio/src/worklet.ts`)                                                                                                        | `duckGains` in the same mixer                           |
| Web export and offline mix | Same chain per span in `offline.ts`                                                                                                                                                                   | Same                                                    |
| Android                    | `CleanupProcessor` (`AudioCleanup.kt`), a Media3 `BaseAudioProcessor` in the clip's audio effects, ahead of the gain processor                                                                        | `DuckGain` inside the existing `FadeGain` gain provider |
| iOS                        | `CleanupTap` (`AudioCleanupTap.swift`), an `MTAudioProcessingTap` (pre-effects) on the clip's audio track, with a schedule of clips by composition time; state resets at every clip boundary and seek | Same tap, from the composition frame                    |

Cleanup is skipped entirely (no processor, no tap) when a clip has nothing on.

## Cost

`bun run bench:cleanup` in `packages/web-audio` times the chain on a 128-frame quantum (48 kHz stereo): noise reduction about 4–6 µs (0.15–0.2% of one core on a desktop), enhance voice about 2–3 µs, both about 7–8 µs (about 0.3%). Scaling that by an assumed 20x for a low-end phone gives roughly 6% of a core per clip with both on, inside the audio-thread budget in [performance.md](performance.md) but not measured on a phone. The native ports were written from the same constants and not benchmarked.

## Status

- Verified: core operations and mapping, the DSP in TypeScript against synthetic signals (noise floor down 6, 12 and 24 dB at amounts 0.25, 0.5 and 1 with speech within 0.5 dB), the offline mixer (music 12 dB lower only under the voice), the web e2e that exports WAV and measures the music tone under a voice.
- Not verified: the Kotlin and Swift code has not been compiled or run, and the mobile e2e flow (`apps/mobile/e2e/tests/audio-cleanup.e2e.ts`) has not been run on a device. Compare a clip's cleanup on web and on a phone by ear before trusting parity.
- Android: like the existing fade gain, the duck position is counted from the start of the item's audio stream, so a seek inside a ducked clip in the layered preview restarts that count.

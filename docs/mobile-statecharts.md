# Diagramas de flujos móviles

Los diagramas fueron generados por pstack `/statechart` a partir de los modelos TLA+. Cada skill documenta la propiedad, el alcance y cómo ejecutar TLC. Las transiciones que no cambian el estado visible se omiten.

## Detección de beats

[Modelo y verificación](../.agents/skills/verify-beats/SKILL.md)

```mermaid
---
title: "Detección de beats"
---
stateDiagram-v2
  s0: Idle
  s1: Analyzing
  s2: Applied
  s3: Failed
  s4: RangeChanged
  s5: Discarded
  [*] --> s0
  s0 --> s1: Analyze
  s1 --> s2: Complete
  s1 --> s3: Fail
  s1 --> s4: Trim Clip
  s4 --> s5: Complete Stale
```

## Corte de sujeto

[Modelo y verificación](../.agents/skills/verify-cutout/SKILL.md)

```mermaid
---
title: "Corte de sujeto"
---
stateDiagram-v2
  s0: Idle
  s1: Queued
  s2: Cancelled
  s3: Running
  s4: Applied
  s5: Failed
  s6: RetryQueued
  s7: RetryRunning
  [*] --> s0
  s0 --> s1: Request
  s1 --> s2: Cancel Queued
  s1 --> s3: Dequeue
  s2 --> s6: Retry
  s3 --> s2: Cancel Running
  s3 --> s4: Complete
  s3 --> s5: Fail
  s6 --> s7: Dequeue Retry
  s7 --> s4: Complete Retry
  s7 --> s5: Fail Retry
```

## Exportación

[Modelo y verificación](../.agents/skills/verify-export/SKILL.md)

```mermaid
---
title: "Exportación"
---
stateDiagram-v2
  s0: Waiting
  s1: Cancelled
  s2: Preparing
  s3: Exporting
  s4: Failed
  s5: Saved
  [*] --> s0
  s0 --> s1: Close Waiting
  s0 --> s2: Stabilization Ready
  s2 --> s1: Close Preparing
  s2 --> s3: Encoder Starts
  s2 --> s4: Preparation Fails
  s2 --> s5: Write Text
  s3 --> s1: Export Cancels
  s3 --> s4: Export Fails
  s3 --> s5: Export Succeeds
  s4 --> s2: Retry
```

## Compartir proyecto

[Modelo y verificación](../.agents/skills/verify-project-share/SKILL.md)

```mermaid
---
title: "Compartir proyecto"
---
stateDiagram-v2
  s0: Idle
  s1: Preparing
  s2: ConfirmLarge
  s3: Failed
  s4: Packing
  s5: PreparingRetry
  s6: Sharing
  [*] --> s0
  s0 --> s1: Select Project
  s1 --> s2: Large Archive
  s1 --> s3: Cannot Prepare
  s1 --> s4: Small Archive
  s2 --> s0: Dismiss
  s2 --> s4: Confirm
  s3 --> s5: Retry
  s4 --> s0: Cancel
  s4 --> s3: Pack Fails
  s4 --> s6: Packed
  s5 --> s3: Retry Fails
  s5 --> s4: Prepared Retry
  s6 --> s0: Share Complete
  s6 --> s3: Share Fails
```

## Grabadora

[Modelo y verificación](../.agents/skills/verify-recorder/SKILL.md)

```mermaid
---
title: "Grabadora"
---
stateDiagram-v2
  s0: idle
  s1: Countdown
  s2: Recording
  s3: Pausing
  s4: Saving
  s5: Paused
  [*] --> s0
  s0 --> s1: Timer Set
  s0 --> s2: Record
  s1 --> s0: Cancel Countdown
  s1 --> s2: Timer Elapsed
  s2 --> s3: Pause
  s2 --> s4: Stop
  s3 --> s5: Pause Confirmed
  s3 --> s4: Stop While Pausing
  s4 --> s0: Save Finished
  s5 --> s2: Resume
  s5 --> s4: Stop Paused
```

## Storyboard

[Modelo y verificación](../.agents/skills/verify-storyboard/SKILL.md)

```mermaid
---
title: "Storyboard"
---
stateDiagram-v2
  s0: Loading
  s1: Corrupt
  s2: Ready
  s3: Dirty
  s4: ResetConfirmed
  s5: SaveError
  [*] --> s0
  s0 --> s1: Load Corrupt
  s0 --> s2: Load Valid
  s1 --> s4: Confirm Reset
  s2 --> s3: Edit
  s3 --> s2: Save
  s3 --> s5: Rollback
  s4 --> s3: Reset
  s5 --> s3: Edit Again
```

## Transcripción

[Modelo y verificación](../.agents/skills/verify-transcript/SKILL.md)

```mermaid
---
title: "Transcripción"
---
stateDiagram-v2
  s0: Idle
  s1: Permission
  s2: Cancelled
  s3: Working
  s4: Empty
  s5: Failed
  s6: Ready
  [*] --> s0
  s0 --> s1: Request
  s1 --> s0: Deny
  s1 --> s2: Cancel Permission
  s1 --> s3: Allow
  s2 --> s0: Reset
  s3 --> s2: Cancel
  s3 --> s4: No Words
  s3 --> s5: Fail
  s3 --> s6: Finish
```

## Voz en off

[Modelo y verificación](../.agents/skills/verify-voice-over/SKILL.md)

```mermaid
---
title: "Voz en off"
---
stateDiagram-v2
  s0: Starting
  s1: Denied
  s2: Failed
  s3: Ready
  s4: Countdown
  s5: Closed
  s6: StartingPlayback
  s7: Recording
  s8: Saving
  [*] --> s0
  s0 --> s1: Permission Denied
  s0 --> s2: Prepare Fails
  s0 --> s3: Permission Granted
  s3 --> s4: Record
  s4 --> s5: Close Countdown
  s4 --> s6: Timer Elapsed
  s6 --> s2: Playback Fails
  s6 --> s5: Close While Starting
  s6 --> s7: Playback Ready
  s7 --> s8: Stop
  s8 --> s2: Save Fails
  s8 --> s5: Save Complete
```

## Contraejemplos de los modelos

TLC aceptó las ocho configuraciones base y rechazó las ocho variantes `Broken.cfg`. Estas rutas pertenecen a las variantes del modelo. No se reprodujeron en la aplicación.

- **beats** — Idle → Analyze: Analyzing → Trim Clip: RangeChanged → Stale Completion: Applied
- **cutout** — Idle → Request: Queued → Cancel Queued: Cancelled → Retry: RetryQueued → Stale Completion: Applied
- **export** — Waiting → Stabilization Ready: Preparing → Close Preparing: Cancelled → Stale Completion: Exporting
- **project-share** — Idle → Select Project: Preparing → Cannot Prepare: Failed → Retry: PreparingRetry → Stale Completion: Failed
- **recorder** — idle → Record: Recording → Pause: Pausing → Stop While Pausing: Saving → Stale Completion: Paused
- **storyboard** — Loading → Load Corrupt: Corrupt → Stale Completion: Dirty
- **transcript** — Idle → Request: Permission → Allow: Working → Cancel: Cancelled → Stale Completion: Ready
- **voice-over** — Starting → Permission Granted: Ready → Record: Countdown → Timer Elapsed: StartingPlayback → Close While Starting: Closed → Stale Completion: Recording

Para regenerar un diagrama, copia el directorio de la skill a una carpeta temporal y ejecuta desde la copia el script de pstack:

```sh
"$PSTACK_STATECHART" Flow.tla --view view.mjs --out "$(mktemp -d)"
```

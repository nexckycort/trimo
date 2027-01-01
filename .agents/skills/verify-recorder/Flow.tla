---- MODULE Flow ----
CONSTANT Broken
VARIABLES phase, violated

Init == /\ phase = "idle" /\ violated = FALSE

TimerSet == /\ phase = "idle" /\ phase' = "Countdown" /\ UNCHANGED violated

TimerElapsed == /\ phase = "Countdown" /\ phase' = "Recording" /\ UNCHANGED violated

CancelCountdown == /\ phase = "Countdown" /\ phase' = "idle" /\ UNCHANGED violated

Record == /\ phase = "idle" /\ phase' = "Recording" /\ UNCHANGED violated

Pause == /\ phase = "Recording" /\ phase' = "Pausing" /\ UNCHANGED violated

PauseConfirmed == /\ phase = "Pausing" /\ phase' = "Paused" /\ UNCHANGED violated

Resume == /\ phase = "Paused" /\ phase' = "Recording" /\ UNCHANGED violated

Stop == /\ phase = "Recording" /\ phase' = "Saving" /\ UNCHANGED violated

StopWhilePausing == /\ phase = "Pausing" /\ phase' = "SavingDuringPause" /\ UNCHANGED violated

StopPaused == /\ phase = "Paused" /\ phase' = "Saving" /\ UNCHANGED violated

SaveFinished == /\ phase = "Saving" /\ phase' = "idle" /\ UNCHANGED violated

SaveAfterPendingPause == /\ phase = "SavingDuringPause" /\ phase' = "idle" /\ UNCHANGED violated

StaleCompletion == /\ Broken /\ phase = "SavingDuringPause" /\ phase' = "Paused" /\ violated' = TRUE

Wait == UNCHANGED <<phase, violated>>

Next ==
  \/ TimerSet
  \/ TimerElapsed
  \/ CancelCountdown
  \/ Record
  \/ Pause
  \/ PauseConfirmed
  \/ Resume
  \/ Stop
  \/ StopWhilePausing
  \/ StopPaused
  \/ SaveFinished
  \/ SaveAfterPendingPause
  \/ StaleCompletion
  \/ Wait

Safe == ~violated
====

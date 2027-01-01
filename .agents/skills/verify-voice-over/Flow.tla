---- MODULE Flow ----
CONSTANT Broken
VARIABLES phase, violated

Init == /\ phase = "Starting" /\ violated = FALSE

PermissionGranted == /\ phase = "Starting" /\ phase' = "Ready" /\ UNCHANGED violated

PermissionDenied == /\ phase = "Starting" /\ phase' = "Denied" /\ UNCHANGED violated

PrepareFails == /\ phase = "Starting" /\ phase' = "Failed" /\ UNCHANGED violated

Record == /\ phase = "Ready" /\ phase' = "Countdown" /\ UNCHANGED violated

TimerElapsed == /\ phase = "Countdown" /\ phase' = "StartingPlayback" /\ UNCHANGED violated

CloseCountdown == /\ phase = "Countdown" /\ phase' = "Closed" /\ UNCHANGED violated

PlaybackReady == /\ phase = "StartingPlayback" /\ phase' = "Recording" /\ UNCHANGED violated

CloseWhileStarting == /\ phase = "StartingPlayback" /\ phase' = "ClosedWhileStarting" /\ UNCHANGED violated

PlaybackFails == /\ phase = "StartingPlayback" /\ phase' = "Failed" /\ UNCHANGED violated

Stop == /\ phase = "Recording" /\ phase' = "Saving" /\ UNCHANGED violated

SaveComplete == /\ phase = "Saving" /\ phase' = "Closed" /\ UNCHANGED violated

SaveFails == /\ phase = "Saving" /\ phase' = "Failed" /\ UNCHANGED violated

StaleCompletion == /\ Broken /\ phase = "ClosedWhileStarting" /\ phase' = "Recording" /\ violated' = TRUE

Wait == UNCHANGED <<phase, violated>>

Next ==
  \/ PermissionGranted
  \/ PermissionDenied
  \/ PrepareFails
  \/ Record
  \/ TimerElapsed
  \/ CloseCountdown
  \/ PlaybackReady
  \/ CloseWhileStarting
  \/ PlaybackFails
  \/ Stop
  \/ SaveComplete
  \/ SaveFails
  \/ StaleCompletion
  \/ Wait

Safe == ~violated
====

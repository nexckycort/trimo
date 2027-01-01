---- MODULE Flow ----
CONSTANT Broken
VARIABLES phase, violated

Init == /\ phase = "Idle" /\ violated = FALSE

Analyze == /\ phase = "Idle" /\ phase' = "Analyzing" /\ UNCHANGED violated

MoveClip == /\ phase = "Analyzing" /\ phase' = "Analyzing" /\ UNCHANGED violated

TrimClip == /\ phase = "Analyzing" /\ phase' = "RangeChanged" /\ UNCHANGED violated

Complete == /\ phase = "Analyzing" /\ phase' = "Applied" /\ UNCHANGED violated

Fail == /\ phase = "Analyzing" /\ phase' = "Failed" /\ UNCHANGED violated

CompleteStale == /\ phase = "RangeChanged" /\ phase' = "Discarded" /\ UNCHANGED violated

StaleCompletion == /\ Broken /\ phase = "RangeChanged" /\ phase' = "Applied" /\ violated' = TRUE

Wait == UNCHANGED <<phase, violated>>

Next ==
  \/ Analyze
  \/ MoveClip
  \/ TrimClip
  \/ Complete
  \/ Fail
  \/ CompleteStale
  \/ StaleCompletion
  \/ Wait

Safe == ~violated
====

---- MODULE Flow ----
CONSTANT Broken
VARIABLES phase, violated

Init == /\ phase = "Loading" /\ violated = FALSE

LoadValid == /\ phase = "Loading" /\ phase' = "Ready" /\ UNCHANGED violated

LoadCorrupt == /\ phase = "Loading" /\ phase' = "Corrupt" /\ UNCHANGED violated

ConfirmReset == /\ phase = "Corrupt" /\ phase' = "ResetConfirmed" /\ UNCHANGED violated

Reset == /\ phase = "ResetConfirmed" /\ phase' = "Dirty" /\ UNCHANGED violated

Edit == /\ phase = "Ready" /\ phase' = "Dirty" /\ UNCHANGED violated

Save == /\ phase = "Dirty" /\ phase' = "Ready" /\ UNCHANGED violated

Rollback == /\ phase = "Dirty" /\ phase' = "SaveError" /\ UNCHANGED violated

EditAgain == /\ phase = "SaveError" /\ phase' = "Dirty" /\ UNCHANGED violated

StaleCompletion == /\ Broken /\ phase = "Corrupt" /\ phase' = "Dirty" /\ violated' = TRUE

Wait == UNCHANGED <<phase, violated>>

Next ==
  \/ LoadValid
  \/ LoadCorrupt
  \/ ConfirmReset
  \/ Reset
  \/ Edit
  \/ Save
  \/ Rollback
  \/ EditAgain
  \/ StaleCompletion
  \/ Wait

Safe == ~violated
====

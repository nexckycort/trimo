---- MODULE Flow ----
CONSTANT Broken
VARIABLES phase, violated

Init == /\ phase = "Idle" /\ violated = FALSE

SelectProject == /\ phase = "Idle" /\ phase' = "Preparing" /\ UNCHANGED violated

LargeArchive == /\ phase = "Preparing" /\ phase' = "ConfirmLarge" /\ UNCHANGED violated

SmallArchive == /\ phase = "Preparing" /\ phase' = "Packing" /\ UNCHANGED violated

CannotPrepare == /\ phase = "Preparing" /\ phase' = "Failed" /\ UNCHANGED violated

Confirm == /\ phase = "ConfirmLarge" /\ phase' = "Packing" /\ UNCHANGED violated

Dismiss == /\ phase = "ConfirmLarge" /\ phase' = "Idle" /\ UNCHANGED violated

Packed == /\ phase = "Packing" /\ phase' = "Sharing" /\ UNCHANGED violated

PackFails == /\ phase = "Packing" /\ phase' = "Failed" /\ UNCHANGED violated

Cancel == /\ phase = "Packing" /\ phase' = "Idle" /\ UNCHANGED violated

ShareComplete == /\ phase = "Sharing" /\ phase' = "Idle" /\ UNCHANGED violated

ShareFails == /\ phase = "Sharing" /\ phase' = "Failed" /\ UNCHANGED violated

Retry == /\ phase = "Failed" /\ phase' = "PreparingRetry" /\ UNCHANGED violated

PreparedRetry == /\ phase = "PreparingRetry" /\ phase' = "Packing" /\ UNCHANGED violated

RetryFails == /\ phase = "PreparingRetry" /\ phase' = "Failed" /\ UNCHANGED violated

StaleCompletion == /\ Broken /\ phase = "PreparingRetry" /\ phase' = "Failed" /\ violated' = TRUE

Wait == UNCHANGED <<phase, violated>>

Next ==
  \/ SelectProject
  \/ LargeArchive
  \/ SmallArchive
  \/ CannotPrepare
  \/ Confirm
  \/ Dismiss
  \/ Packed
  \/ PackFails
  \/ Cancel
  \/ ShareComplete
  \/ ShareFails
  \/ Retry
  \/ PreparedRetry
  \/ RetryFails
  \/ StaleCompletion
  \/ Wait

Safe == ~violated
====

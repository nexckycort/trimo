---- MODULE Flow ----
CONSTANT Broken
VARIABLES phase, violated

Init == /\ phase = "Idle" /\ violated = FALSE

Request == /\ phase = "Idle" /\ phase' = "Permission" /\ UNCHANGED violated

Allow == /\ phase = "Permission" /\ phase' = "Working" /\ UNCHANGED violated

Deny == /\ phase = "Permission" /\ phase' = "Idle" /\ UNCHANGED violated

CancelPermission == /\ phase = "Permission" /\ phase' = "Cancelled" /\ UNCHANGED violated

Finish == /\ phase = "Working" /\ phase' = "Ready" /\ UNCHANGED violated

NoWords == /\ phase = "Working" /\ phase' = "Empty" /\ UNCHANGED violated

Fail == /\ phase = "Working" /\ phase' = "Failed" /\ UNCHANGED violated

Cancel == /\ phase = "Working" /\ phase' = "CancelledWhileWorking" /\ UNCHANGED violated

Reset == /\ phase \in {"Cancelled", "CancelledWhileWorking"} /\ phase' = "Idle" /\ UNCHANGED violated

StaleCompletion == /\ Broken /\ phase = "CancelledWhileWorking" /\ phase' = "Ready" /\ violated' = TRUE

Wait == UNCHANGED <<phase, violated>>

Next ==
  \/ Request
  \/ Allow
  \/ Deny
  \/ CancelPermission
  \/ Finish
  \/ NoWords
  \/ Fail
  \/ Cancel
  \/ Reset
  \/ StaleCompletion
  \/ Wait

Safe == ~violated
====

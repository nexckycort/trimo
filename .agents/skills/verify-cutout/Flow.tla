---- MODULE Flow ----
CONSTANT Broken
VARIABLES phase, violated

Init == /\ phase = "Idle" /\ violated = FALSE

Request == /\ phase = "Idle" /\ phase' = "Queued" /\ UNCHANGED violated

Dequeue == /\ phase = "Queued" /\ phase' = "Running" /\ UNCHANGED violated

CancelQueued == /\ phase = "Queued" /\ phase' = "Cancelled" /\ UNCHANGED violated

CancelRunning == /\ phase = "Running" /\ phase' = "Cancelled" /\ UNCHANGED violated

Complete == /\ phase = "Running" /\ phase' = "Applied" /\ UNCHANGED violated

Fail == /\ phase = "Running" /\ phase' = "Failed" /\ UNCHANGED violated

Retry == /\ phase = "Cancelled" /\ phase' = "RetryQueued" /\ UNCHANGED violated

DequeueRetry == /\ phase = "RetryQueued" /\ phase' = "RetryRunning" /\ UNCHANGED violated

CompleteRetry == /\ phase = "RetryRunning" /\ phase' = "Applied" /\ UNCHANGED violated

FailRetry == /\ phase = "RetryRunning" /\ phase' = "Failed" /\ UNCHANGED violated

StaleCompletion == /\ Broken /\ phase = "RetryQueued" /\ phase' = "Applied" /\ violated' = TRUE

Wait == UNCHANGED <<phase, violated>>

Next ==
  \/ Request
  \/ Dequeue
  \/ CancelQueued
  \/ CancelRunning
  \/ Complete
  \/ Fail
  \/ Retry
  \/ DequeueRetry
  \/ CompleteRetry
  \/ FailRetry
  \/ StaleCompletion
  \/ Wait

Safe == ~violated
====

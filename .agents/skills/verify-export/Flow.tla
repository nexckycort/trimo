---- MODULE Flow ----
CONSTANT Broken
VARIABLES phase, violated

Init == /\ phase = "Waiting" /\ violated = FALSE

StabilizationReady == /\ phase = "Waiting" /\ phase' = "Preparing" /\ UNCHANGED violated

CloseWaiting == /\ phase = "Waiting" /\ phase' = "Cancelled" /\ UNCHANGED violated

EncoderStarts == /\ phase = "Preparing" /\ phase' = "Exporting" /\ UNCHANGED violated

ClosePreparing == /\ phase = "Preparing" /\ phase' = "ClosedDuringPreparation" /\ UNCHANGED violated

WriteText == /\ phase = "Preparing" /\ phase' = "Saved" /\ UNCHANGED violated

PreparationFails == /\ phase = "Preparing" /\ phase' = "Failed" /\ UNCHANGED violated

ExportSucceeds == /\ phase = "Exporting" /\ phase' = "Saved" /\ UNCHANGED violated

ExportFails == /\ phase = "Exporting" /\ phase' = "Failed" /\ UNCHANGED violated

ExportCancels == /\ phase = "Exporting" /\ phase' = "Cancelled" /\ UNCHANGED violated

Retry == /\ phase = "Failed" /\ phase' = "Preparing" /\ UNCHANGED violated

StaleCompletion == /\ Broken /\ phase = "ClosedDuringPreparation" /\ phase' = "Exporting" /\ violated' = TRUE

Wait == UNCHANGED <<phase, violated>>

Next ==
  \/ StabilizationReady
  \/ CloseWaiting
  \/ EncoderStarts
  \/ ClosePreparing
  \/ WriteText
  \/ PreparationFails
  \/ ExportSucceeds
  \/ ExportFails
  \/ ExportCancels
  \/ Retry
  \/ StaleCompletion
  \/ Wait

Safe == ~violated
====

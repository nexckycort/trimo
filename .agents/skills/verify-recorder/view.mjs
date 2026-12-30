export const title = "Grabadora"
export const state = (vars) => vars.phase === "SavingDuringPause" ? "Saving" : vars.phase
export const step = (action) => action === "SaveAfterPendingPause" ? "Save Finished" : action.split(/(?=[A-Z])/).join(" ")

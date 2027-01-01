export const title = "Transcripción"
export const state = (vars) => vars.phase === "CancelledWhileWorking" ? "Cancelled" : vars.phase
export const step = (action) => action.split(/(?=[A-Z])/).join(" ")

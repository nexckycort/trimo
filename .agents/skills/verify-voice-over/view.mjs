export const title = "Voz en off"
export const state = (vars) => vars.phase === "ClosedWhileStarting" ? "Closed" : vars.phase
export const step = (action) => action.split(/(?=[A-Z])/).join(" ")

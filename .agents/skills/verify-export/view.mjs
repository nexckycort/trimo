export const title = "Exportación"
export const state = (vars) => vars.phase === "ClosedDuringPreparation" ? "Cancelled" : vars.phase
export const step = (action) => action.split(/(?=[A-Z])/).join(" ")

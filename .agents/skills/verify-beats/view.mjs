export const title = "Detección de beats"
export const state = (vars) => vars.phase
export const step = (action) => action.split(/(?=[A-Z])/).join(" ")

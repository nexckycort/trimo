export const title = "Compartir proyecto"
export const state = (vars) => vars.phase
export const step = (action) => action.split(/(?=[A-Z])/).join(" ")

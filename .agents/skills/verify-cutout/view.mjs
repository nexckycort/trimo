export const title = "Corte de sujeto"
export const state = (vars) => vars.phase
export const step = (action) => action.split(/(?=[A-Z])/).join(" ")

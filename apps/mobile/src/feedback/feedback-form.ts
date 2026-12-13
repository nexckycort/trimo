export const feedbackPayload = (form: { message: string; email: string }) => {
  const message = form.message.trim()
  const email = form.email.trim()
  if (message === '' || !emailLooksValid(email)) return null
  return email === '' ? { message } : { message, email }
}

export const emailLooksValid = (email: string) =>
  email.trim() === '' || EMAIL.test(email.trim())

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

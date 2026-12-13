import type { FeedbackStrings } from './en-feedback.ts'

export const esFeedback: FeedbackStrings = {
  feedback: {
    section: 'Ayuda y comentarios',
    suggest: 'Sugerir una función',
    report: 'Reportar un problema',
    errorReports: 'Enviar reportes de errores anónimos',
    errorReportsHint: 'Solo datos técnicos, nunca tus videos.',
    idea: {
      title: 'Sugerir una función',
      intro: '¿Qué te gustaría que hiciera Trimo?',
      messageLabel: 'Tu idea',
      placeholder: 'Describe la función y cómo la usarías',
    },
    bug: {
      title: 'Reportar un problema',
      intro:
        'Cuéntanos qué pasó. Trimo añade la versión de la app y sus últimos errores, nunca tus videos.',
      messageLabel: '¿Qué salió mal?',
      placeholder: '¿Qué estabas haciendo y qué esperabas que pasara?',
    },
    emailLabel: 'Email (opcional)',
    emailPlaceholder: 'Solo si quieres respuesta',
    invalidEmail: 'Revisa el email.',
    send: 'Enviar',
    sending: 'Enviando…',
    retry: 'Reintentar',
    failed: 'No se pudo enviar. Inténtalo de nuevo en un momento.',
    thanks: '¡Gracias!',
    sent: 'Recibimos tu mensaje.',
    queued: 'Se enviará cuando haya conexión.',
  },
  crash: {
    title: 'Algo salió mal',
    body: 'Trimo encontró un error inesperado. Inténtalo de nuevo y, si se repite, repórtalo desde Ayuda y comentarios.',
    retry: 'Reintentar',
  },
}

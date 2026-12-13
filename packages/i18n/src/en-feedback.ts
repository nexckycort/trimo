export const enFeedback = {
  feedback: {
    section: 'Help and feedback',
    suggest: 'Suggest a feature',
    report: 'Report a problem',
    errorReports: 'Send anonymous error reports',
    errorReportsHint: 'Technical details only, never your videos.',
    idea: {
      title: 'Suggest a feature',
      intro: 'What would you like Trimo to do?',
      messageLabel: 'Your idea',
      placeholder: 'Describe the feature and how you would use it',
    },
    bug: {
      title: 'Report a problem',
      intro:
        'Tell us what happened. Trimo adds the app version and its latest errors, never your videos.',
      messageLabel: 'What went wrong?',
      placeholder: 'What were you doing, and what did you expect?',
    },
    emailLabel: 'Email (optional)',
    emailPlaceholder: 'Only if you want a reply',
    invalidEmail: 'Check the email address.',
    send: 'Send',
    sending: 'Sending…',
    retry: 'Try again',
    failed: 'It could not be sent. Try again in a moment.',
    thanks: 'Thank you!',
    sent: 'We got your message.',
    queued: 'It will be sent when you are online.',
  },
  crash: {
    title: 'Something went wrong',
    body: 'Trimo ran into an unexpected error. Try again, and if it keeps happening, report it from Help and feedback.',
    retry: 'Try again',
  },
}

export type FeedbackStrings = typeof enFeedback

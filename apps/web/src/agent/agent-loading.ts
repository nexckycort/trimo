export const shouldLoadAgentFeatures = (status: string) =>
  status === 'consent' || status === 'resume'

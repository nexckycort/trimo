import type { WebAgentStrings } from './en-web-agent.ts'

export const esWebAgent: WebAgentStrings = {
  webAgent: {
    connect: 'Conectar agente',
    consentTitle: '¿Conectar un agente de IA?',
    consentBody:
      'Un programa en esta computadora quiere leer tus proyectos y archivos de Trimo. Continúa solo si tú lo iniciaste.',
    consentPermission:
      'Chrome puede pedir permiso para conectarse a apps en este dispositivo.',
    access: 'Permisos del agente',
    editAccess: 'Permitir edición',
    exportAccess: 'Permitir exportación',
    copyContext: 'Copiar contexto para el agente',
    contextCopied: 'Contexto del agente copiado',
    contextCopyFailed: 'No se pudo copiar el contexto del agente',
    agentEdits: 'Ediciones del agente',
    recentBatches: 'Ediciones recientes del agente',
    revert: 'Revertir',
    revertBlocked: 'Las ediciones posteriores cambiaron los mismos elementos.',
    batchLabel: (count) => `${count} ${count === 1 ? 'edición' : 'ediciones'}`,
    confirm: 'Conectar',
    codeLabel: 'Código o enlace de conexión',
    codeInvalid: 'Ese código no es válido.',
    connecting: 'Conectando con el agente…',
    connected: 'Agente conectado',
    reconnecting: 'Reconectando…',
    reconnect: 'Reconectar',
    disconnect: 'Desconectar',
    blocked:
      'Chrome bloqueó la conexión. Permite el acceso a la red local para este sitio en la configuración del sitio y vuelve a conectar.',
    replaced: 'El agente pasó a otra pestaña.',
    ended: 'El agente se desconectó.',
    importing: (name) => `Recibiendo ${name}`,
    exporting: 'Exportando para el agente',
    sending: 'Enviando la exportación',
  },
}

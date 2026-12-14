import type { enWebTransfer } from './en-web-transfer.ts'

export const esWebTransfer: typeof enWebTransfer = {
  transfer: {
    receive: 'Recibir del celular',
    send: 'Enviar al celular',
    connectPhone: 'Conectar con el PC',
    receiveHint:
      'Abre el proyecto en tu celular, elige Compartir y luego Conectar con el PC.',
    sendHint:
      'En la pantalla de inicio de tu celular, abre Conectar con el PC.',
    codeLabel: 'Código del celular',
    connect: 'Conectar',
    connecting: 'Conectando con tu celular…',
    preparing: 'Preparando el proyecto…',
    cancel: 'Cancelar',
    close: 'Cerrar',
    retry: 'Reintentar',
    sendAnyway: 'Enviar de todos modos',
    cancelSend: 'Cancelar',
    updatePhone:
      'Actualiza Trimo en el celular antes de transferir este proyecto.',
    busy: 'El celular ya está recibiendo otro proyecto. Inténtalo de nuevo en un momento.',
    sent: 'El proyecto está en tu celular. Trimo está preparando sus vistas previas.',
    progress: (bytes, total) => `${bytes} de ${total}`,
    progressLabel: 'Progreso de la transferencia',
    wrongCode:
      'El código no es correcto. Revisa el que aparece en tu celular e inténtalo de nuevo.',
    locked:
      'Hubo demasiados intentos incorrectos. Vuelve a abrir la pantalla en tu celular para obtener un código nuevo.',
    unreachable:
      'Revisa que ambos dispositivos estén conectados a la misma red Wi-Fi. Las redes públicas y de invitados suelen impedir que los dispositivos se encuentren. También puedes usar un archivo .trimo.',
    permissionDenied:
      'Permite el acceso a la red local para este sitio en Chrome: abre la configuración del sitio desde la barra de direcciones, elige Permitir en Acceso a la red local e inténtalo de nuevo.',
    nothingOffered:
      'Abre el proyecto en tu celular y elige Conectar con el PC.',
    tooOld:
      'La aplicación del celular es demasiado antigua para transferir proyectos. Actualiza Trimo e inténtalo de nuevo.',
    noSpacePhone:
      'No hay suficiente espacio libre en el celular para este proyecto.',
    undecodable: (count, codec) =>
      count === 1
        ? `1 clip usa ${codec}, que este celular no puede reproducir.`
        : `${count} clips usan ${codec}, que este celular no puede reproducir.`,
    interrupted:
      'Se interrumpió la transferencia. Inténtalo de nuevo para continuar desde donde quedó.',
    badCode: 'Ingresa el código de 16 caracteres que aparece en tu celular.',
  },
}

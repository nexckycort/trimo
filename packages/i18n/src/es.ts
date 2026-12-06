import type { Strings } from './en.ts'
import { esBrand } from './es-brand.ts'
import { esEditing } from './es-editing.ts'
import { esExport } from './es-export.ts'
import { esHome } from './es-home.ts'
import { esVisual } from './es-visual.ts'

export const es: Strings = {
  ...esHome,
  ...esBrand,
  ...esEditing,
  ...esVisual,
  projectFile: {
    packing: (percent) => `Preparando el proyecto… ${percent}%`,
    importing: (percent) => `Importando… ${percent}%`,
    shareTitle: 'Compartir proyecto',
    largeTitle: 'Proyecto grande',
    largeMessage: (size) =>
      `Este proyecto y sus archivos ocupan ${size}. Compartirlo puede tardar y usar mucho espacio.`,
    shareAnyway: 'Compartir',
    shareFailed: 'No se pudo compartir el proyecto',
    importFailed: 'No se pudo importar el proyecto',
    shareError: 'Algo salió mal al preparar el proyecto. Inténtalo de nuevo.',
    importUnreadable:
      'Trimo no pudo leer este archivo. Comprueba que terminó de descargarse e inténtalo de nuevo.',
    noSpace:
      'No hay suficiente espacio libre. Libera espacio e inténtalo de nuevo.',
    notAProject: 'Este archivo no es un proyecto de Trimo.',
    corrupt: 'Este archivo de proyecto está dañado y no se pudo importar.',
    fromNewerVersion:
      'Este proyecto se creó con una versión más reciente de Trimo. Actualiza la app para importarlo.',
  },
  relativeDate: {
    justNow: 'Justo ahora',
    minutesAgo: (minutes) => `Hace ${minutes} min`,
    hoursAgo: (hours) => `Hace ${hours} h`,
    yesterday: 'Ayer',
    daysAgo: (days) => `Hace ${days} días`,
  },
  recorder: {
    record: 'Grabar',
    startRecording: 'Empezar a grabar',
    stopRecording: 'Detener la grabación',
    pause: 'Pausar la grabación',
    resume: 'Reanudar la grabación',
    paused: 'En pausa',
    cancelCountdown: 'Cancelar la cuenta atrás',
    flip: 'Cambiar de cámara',
    torchOn: 'Encender la luz',
    torchOff: 'Apagar la luz',
    gridOn: 'Mostrar la cuadrícula',
    gridOff: 'Ocultar la cuadrícula',
    timerOff: 'Temporizador apagado',
    timer: (seconds) => `Temporizador de ${seconds} segundos`,
    timerShort: (seconds) => `${seconds}s`,
    quality: (quality) => `Resolución ${quality}`,
    teleprompter: 'Teleprompter',
    showTeleprompter: 'Mostrar el teleprompter',
    hideTeleprompter: 'Ocultar el teleprompter',
    script: 'Guion',
    scriptPlaceholder: 'Escribe o pega lo que quieres decir',
    emptyScript: 'Toca para escribir tu guion',
    prompterHint: 'Toca para pausar o reanudar el desplazamiento.',
    speed: 'Velocidad',
    fontSize: 'Tamaño del texto',
    mirror: 'Reflejar el texto',
    permissionTitle: 'Graba con Trimo',
    permissionBody:
      'Permite el acceso a la cámara para grabar videos y al micrófono para grabar su sonido.',
    allow: 'Permitir acceso',
    openSettings: 'Abrir ajustes',
    recordFailed: 'La grabación falló',
    recordFailedBody: 'No se guardó nada. Intenta grabar de nuevo.',
    saveFailed: 'No se pudo guardar la grabación',
    saveFailedBody:
      'Asegúrate de que tu teléfono tenga espacio libre e inténtalo de nuevo.',
    cameraFailed: 'La cámara no pudo iniciarse',
    cameraFailedBody:
      'Cierra otras apps que usen la cámara e inténtalo de nuevo.',
  },
  socialPreview: {
    title: 'Vista redes',
    layouts: {
      off: 'Apagada',
      tiktok: 'TikTok',
      reels: 'Reels',
      shorts: 'Shorts',
    },
    name: '@tu_nombre',
    follow: 'Seguir',
    description: 'Aquí va la descripción de tu video #trimo',
    sound: 'Sonido original',
    verticalOnly:
      'Las redes muestran video vertical. Cambia el lienzo a 9:16 para verlo.',
  },
  voiceOver: {
    title: 'Grabar voz',
    record: 'Grabar',
    stop: 'Detener',
    muteVideo: 'Silenciar video',
    recording: 'Grabando',
    level: 'Nivel del micrófono',
    denied: 'Trimo necesita acceso al micrófono para grabar una voz en off.',
    openSettings: 'Abrir ajustes',
    failed: 'No se pudo guardar la grabación.',
  },
  beats: {
    title: 'Ritmo',
    mark: 'Marcar',
    detect: 'Detectar',
    clear: 'Borrar',
    analyzing: 'Buscando el ritmo…',
    failed: 'No se pudo encontrar el ritmo de este audio.',
    noAudio: 'Agrega música para detectar su ritmo.',
  },
  text: {
    add: 'Texto',
    addText: 'Agregar texto',
    style: 'Estilo',
    size: 'Tamaño',
    placeholder: 'Tu texto',
    edit: 'Editar texto',
    contentLabel: 'Texto',
    background: 'Fondo',
    delete: 'Eliminar texto',
    duplicate: 'Duplicar texto',
    resize: 'Girar y cambiar el tamaño del texto',
    safeArea: 'Mantén el texto dentro del recuadro',
    move: 'Posición del texto. Arrástralo para moverlo y pellízcalo para cambiar su tamaño.',
    colors: {
      white: 'Blanco',
      black: 'Negro',
      yellow: 'Amarillo',
      red: 'Rojo',
      blue: 'Azul',
    },
    sizes: {
      small: { short: 'P', label: 'Pequeño' },
      medium: { short: 'M', label: 'Mediano' },
      large: { short: 'G', label: 'Grande' },
    },
  },
  captions: {
    title: 'Subtítulos',
    language: 'Idioma',
    style: 'Estilo de subtítulos',
    generate: 'Generar',
    regenerate: 'Generar de nuevo',
    getLanguage: 'Descargar idioma',
    generating: 'Escuchando tu video…',
    removeAll: 'Quitar todos los subtítulos',
    unavailable: 'Este teléfono no puede crear subtítulos en el dispositivo.',
    notInstalled: 'Sin descargar',
    styles: { classic: 'Clásico', bold: 'Llamativo', clean: 'Limpio' },
    layout: 'Diseño de subtítulos',
    layouts: { singleLine: 'Monolínea', multiLine: 'Multilínea' },
    lines: 'Líneas',
    editLines: 'Editar subtítulos',
    lineAt: (time: string) => `Subtítulo en ${time}. Toca para ir ahí.`,
    noLines: 'Genera subtítulos para editarlos aquí.',
    linked: 'Vinculado',
    unlinked: 'Desvinculado',
    languages: {
      ca: 'Catalán',
      de: 'Alemán',
      en: 'Inglés',
      es: 'Español',
      fr: 'Francés',
      it: 'Italiano',
      pt: 'Portugués',
    },
    problems: {
      permission: {
        title: 'Permite el reconocimiento de voz',
        description:
          'Trimo necesita el reconocimiento de voz para convertir lo que se dice en tu video en subtítulos. Funciona en tu teléfono y tu audio nunca sale de él.',
        action: 'Abrir ajustes',
      },
      language: {
        title: 'Idioma no disponible',
        android:
          'Descarga el paquete de reconocimiento de voz de este idioma y vuelve a intentarlo.',
        ios: 'Activa el dictado para este idioma en Ajustes › General › Teclado y vuelve a intentarlo.',
        action: 'Descargar',
      },
      unavailable: {
        title: 'Subtítulos no disponibles',
        description:
          'El reconocimiento de voz en el dispositivo no está disponible en este teléfono. Trimo nunca envía tu audio a la nube.',
      },
      noSpeech: {
        title: 'No se encontró voz',
        description: 'Trimo no oyó a nadie hablar en este video.',
      },
      failed: {
        title: 'No se pudieron crear los subtítulos',
        description: 'Algo salió mal al escuchar. Vuelve a intentarlo.',
      },
    },
  },
  textTemplates: {
    title: 'Plantillas',
    names: {
      title: 'Título',
      impact: 'Impacto',
      vlog: 'Vlog',
      pastel: 'Pastel',
      caption: 'Subtítulo',
      neon: 'Neón',
      headline: 'Titular',
      diary: 'Diario',
      marker: 'Rotulador',
      magazine: 'Revista',
      retro: 'Retro',
      subtle: 'Sutil',
    },
  },
  words: {
    title: 'Palabras',
    pick: 'Toca las palabras que quieres cambiar',
    color: 'Color de la palabra',
    size: 'Tamaño de la palabra',
    font: 'Fuente de la palabra',
    reset: 'Restablecer palabras',
    sameFont: 'Igual',
    sizes: {
      small: { short: 'S', label: 'Más pequeña' },
      normal: { short: 'M', label: 'Mismo tamaño' },
      large: { short: 'L', label: 'Más grande' },
      huge: { short: 'XL', label: 'Mucho más grande' },
    },
  },
  textStyle: {
    font: 'Fuente',
    systemFont: 'Sistema',
    animation: 'Animación',
    animationIn: 'Entrada',
    animationOut: 'Salida',
    duration: 'Duración',
    preview: 'Vista previa',
    kinds: {
      none: 'Ninguna',
      fade: 'Desvanecer',
      slideUp: 'Subir',
      slideDown: 'Bajar',
      pop: 'Aparecer',
      typewriter: 'Escribir',
      bounce: 'Rebote',
    },
    align: 'Alineación',
    aligns: {
      left: 'Alinear a la izquierda',
      center: 'Centrar',
      right: 'Alinear a la derecha',
    },
    stroke: 'Contorno',
    shadow: 'Sombra',
  },
  cutout: {
    title: 'Recorte',
    removeBackground: 'Quitar fondo',
    finding: 'Buscando a la persona…',
    problems: {
      tooLong: {
        title: 'Superposición demasiado larga',
        description:
          'Recorta la superposición a un minuto o menos para quitarle el fondo.',
      },
      noPerson: {
        title: 'No se encontró a nadie',
        description:
          'El recorte conserva a las personas. Prueba con un vídeo o una foto donde alguien se vea con claridad.',
      },
      unsupported: {
        title: 'No disponible',
        description: 'Este dispositivo no puede detectar personas en vídeos.',
      },
      failed: {
        title: 'No se pudo quitar el fondo',
        description:
          'Algo salió mal al procesar esta superposición. Inténtalo de nuevo.',
      },
    },
  },
  compress: {
    title: 'Comprimir video',
    open: 'Comprimir video',
    target: 'Objetivo',
    presets: {
      whatsapp: 'WhatsApp',
      email: 'Correo',
      high: 'Calidad',
      size: 'Tamaño',
    },
    hints: {
      whatsapp: '720p, se ve bien en el chat',
      email: 'Menos de 25 MB por video',
      high: '1080p, casi igual al original',
      size: 'Elige cuánto quieres que pese cada video',
    },
    maxSize: 'Tamaño máximo por video',
    megabytes: (value) => `${value} MB`,
    selection: (count, size) =>
      count === 1 ? `1 video · ${size}` : `${count} videos · ${size}`,
    estimate: (before, after, percent) =>
      `${before} → unos ${after} (−${percent}%)`,
    tooLong: (size) =>
      `Algún video es muy largo para ese tamaño. Quedará en unos ${size}.`,
    start: 'Comprimir',
    progress: (current, total) => (percent) =>
      total === 1
        ? `Comprimiendo… ${percent}%`
        : `Comprimiendo ${current} de ${total}… ${percent}%`,
    saved: (count) =>
      count === 1
        ? 'Guardado en la galería'
        : `${count} videos guardados en la galería`,
    result: (before, after) => `${before} → ${after}`,
    failed: 'No se pudo comprimir el video',
  },
  ...esExport,
}

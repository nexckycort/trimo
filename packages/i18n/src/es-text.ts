import type { TextStrings } from './en-text.ts'

export const esText: TextStrings = {
  motion: {
    title: 'Títulos animados',
    lowerThird: 'Rótulo inferior',
    credits: 'Créditos',
    telemetry: 'Telemetría',
    placeholder: 'Tu título',
    subtitle: 'Tu subtítulo',
    speed: '120 km/h',
    stats: 'Estadísticas del viaje',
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
    batch: {
      tools: 'Edición por lotes de subtítulos',
      replace: 'Buscar y reemplazar',
      sync: 'Desplazar subtítulos',
      find: 'Buscar',
      replacement: 'Reemplazar con',
      wholeWord: 'Palabras completas',
      matchCase: 'Distinguir mayúsculas',
      replaceHelp:
        'Corrige palabras que se repiten en los subtítulos. Los títulos no cambian.',
      replaceCount: (count: number) =>
        count === 1
          ? 'Cambiará 1 subtítulo.'
          : `Cambiarán ${count} subtítulos.`,
      skipCount: (count: number) =>
        count === 1
          ? 'Se conserva 1 subtítulo que quedaría vacío.'
          : `Se conservan ${count} subtítulos que quedarían vacíos.`,
      preview: 'Vista previa de los primeros cambios',
      applyReplacement: 'Aplicar reemplazo',
      offset: 'Desplazamiento (ms)',
      offsetHelp:
        'Usa un número negativo para adelantar los subtítulos o uno positivo para retrasarlos. Se mueven juntos y conservan su duración.',
      atStart:
        'Los subtítulos ya empiezan en 0:00 y no se pueden adelantar más.',
      atEnd:
        'Los subtítulos ya llegan al final del video y no se pueden retrasar más.',
      limited: (offset: string) =>
        `Limitado a ${offset} ms para no salir de la línea de tiempo.`,
      firstCue: (before: string, after: string) =>
        `Primer subtítulo: ${before} → ${after}.`,
      applyShift: 'Aplicar desplazamiento',
    },
    title: 'Subtítulos',
    language: 'Idioma',
    style: 'Estilo de subtítulos',
    generate: 'Generar',
    regenerate: 'Generar de nuevo',
    getLanguage: 'Descargar idioma',
    generating: 'Escuchando tu video…',
    importFile: 'Importar .srt o .vtt',
    imported: (count) =>
      count === 1 ? '1 subtítulo importado' : `${count} subtítulos importados`,
    importFailed: 'Este archivo no tiene subtítulos que Trimo pueda leer.',
    fileTooLarge: 'Elige un archivo de subtítulos de 1 MiB o menos.',
    removeAll: 'Quitar todos los subtítulos',
    unavailable: 'Este teléfono no puede crear subtítulos en el dispositivo.',
    notInstalled: 'Sin descargar',
    styles: { classic: 'Clásico', bold: 'Llamativo', clean: 'Limpio' },
    layout: 'Diseño de subtítulos',
    layouts: { singleLine: 'Monolínea', multiLine: 'Multilínea' },
    lines: 'Líneas',
    editLines: 'Editar subtítulos',
    lineAt: (time: string) => `Subtítulo en ${time}. Toca para ir ahí.`,
    lineOptions: (time: string) => `Más opciones del subtítulo en ${time}`,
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
}

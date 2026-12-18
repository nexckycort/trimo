import type { WebAudioMixStrings } from './en-web-audio-mix.ts'

export const esWebAudioMix: WebAudioMixStrings = {
  webAudioMix: {
    title: 'Revisar mezcla',
    intro:
      'Mide toda la línea de tiempo con el mismo mezclador que usa la exportación. No modifica tus clips.',
    check: 'Analizar mezcla',
    recheck: 'Analizar de nuevo',
    progress: (percent) => `Análisis de mezcla · ${percent}%`,
    stale:
      'La mezcla cambió. Vuelve a analizarla para medir los niveles actuales.',
    cancelledByPlayback:
      'El análisis se detuvo al iniciar la reproducción o la exportación.',
    failed:
      'No se pudo analizar la mezcla. Comprueba que el audio se reproduce y que los formatos de origen son compatibles.',
    missing:
      'Falta un archivo con audio. Vuelve a vincularlo e inténtalo de nuevo.',
    tooLong:
      'La revisión de mezcla admite líneas de tiempo de hasta 30 minutos.',
    unavailable:
      'Esta pestaña no puede usar el mezclador compartido. Abre Trimo con el aislamiento entre orígenes habilitado.',
    pendingVoice:
      'Esperando el análisis de voz para incluir la reducción automática de volumen.',
    missingVoice:
      'No se pudieron detectar algunas voces. Se medirá con la actividad de voz disponible.',
    silent:
      'La mezcla está en silencio. Revisa el volumen de los clips y si hay pistas silenciadas.',
    current: 'Mezcla actual',
    integrated: 'Sonoridad integrada',
    peak: 'Pico real',
    range: 'Rango de sonoridad',
    noLoudness:
      'Sin lectura integrada. El contenido audible puede ser muy corto o estar a un volumen muy bajo.',
    target: 'Normalización al exportar',
    estimate: 'Niveles estimados de exportación',
    gain: 'Ganancia',
    beforeEncoding:
      'Estimación antes de codificar. No cambia la reproducción en el editor.',
    peakLimit:
      'Para mantener el pico real en −1 dBTP o menos, ajustar solo la ganancia no alcanza la sonoridad elegida.',
    apply: 'Guardar preferencia de exportación',
    applied:
      'Guardada. La ventana de exportación usará este ajuste por defecto.',
    notSaved: 'El navegador no guardó la preferencia.',
    regions: 'Momentos de mayor sonoridad',
    regionHint:
      'Cada marca indica dónde empiezan los 400 ms de mayor sonoridad de ese segundo. Selecciona una para ir a ese momento.',
  },
}

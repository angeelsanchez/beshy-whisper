export const FROG_BARRIERS = ['sin_inicio', 'enorme', 'miedo', 'aburrido', 'depende'] as const;

export type FrogBarrier = (typeof FROG_BARRIERS)[number];

export interface FrogTemplate {
  readonly barrier: FrogBarrier;
  readonly label: string;
  readonly hint: string;
  readonly firstSteps: ReadonlyArray<string>;
  readonly steps: ReadonlyArray<string>;
}

export const FROG_TEMPLATES: Readonly<Record<FrogBarrier, FrogTemplate>> = {
  sin_inicio: {
    barrier: 'sin_inicio',
    label: 'No sé por dónde empezar',
    hint: 'No hace falta tener el plan entero. Basta con la siguiente acción visible.',
    firstSteps: [
      'Abre el documento y escribe el título',
      'Escribe en una línea qué sería «terminado»',
      'Apunta tres cosas que ya sabes del tema',
    ],
    steps: [
      'Escribe qué resultado quieres al final',
      'Lista lo que necesitas tener a mano',
      'Elige la parte más pequeña y empieza por ella',
      'Busca un ejemplo de alguien que ya lo haya hecho',
    ],
  },
  enorme: {
    barrier: 'enorme',
    label: 'Es enorme',
    hint: 'Trocéalo hasta que cada parte quepa en una sesión corta.',
    firstSteps: [
      'Escribe las partes grandes en una lista',
      'Pon un temporizador de 2 minutos y empieza por la primera parte',
      'Abre la carpeta y crea el archivo de la primera parte',
    ],
    steps: [
      'Divide la tarea en tres o cuatro bloques',
      'Elige el bloque de hoy',
      'Divide ese bloque en pasos de 25 minutos',
      'Decide qué puede esperar a otro día',
    ],
  },
  miedo: {
    barrier: 'miedo',
    label: 'Me da miedo hacerlo mal',
    hint: 'Permítete una primera versión mala. Se mejora después.',
    firstSteps: [
      'Escribe una primera versión rápida que nadie va a ver',
      'Anota qué es lo peor que podría pasar y qué harías',
      'Haz solo el esquema, sin pulir nada',
    ],
    steps: [
      'Haz un borrador sin corregir',
      'Pide a alguien de confianza que le eche un vistazo',
      'Corrige solo lo más importante',
      'Decide cuándo está «suficientemente bien»',
    ],
  },
  aburrido: {
    barrier: 'aburrido',
    label: 'Es aburrido',
    hint: 'Hazlo corto y cerrado: una sesión con hora de fin.',
    firstSteps: [
      'Prepara todo lo necesario encima de la mesa',
      'Haz solo el primer elemento de la lista',
      'Pon tu música de concentración y abre la tarea',
    ],
    steps: [
      'Agrupa todo lo parecido para hacerlo seguido',
      'Haz una sesión de 25 minutos y para',
      'Después, date un descanso que te guste',
      'Termina lo que quede en una segunda sesión',
    ],
  },
  depende: {
    barrier: 'depende',
    label: 'Depende de otra persona',
    hint: 'Tu parte es pedir con claridad. Lo demás no depende de ti.',
    firstSteps: [
      'Escribe el mensaje que tienes que enviar',
      'Anota qué necesitas exactamente de esa persona',
      'Busca su contacto y abre la conversación',
    ],
    steps: [
      'Envía el mensaje con una petición concreta y una fecha',
      'Adelanta la parte que no depende de nadie',
      'Apunta cuándo volver a preguntar si no hay respuesta',
    ],
  },
};

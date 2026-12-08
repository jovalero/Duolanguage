import type {
  ConversationScenarioSlug,
  GameDifficultyTier,
  GameId,
} from '@duolanguage/shared';

export const juegosEs = {
  pageTitle: 'Juegos',
  pageSubtitle:
    'Entrena agilidad, oído, vocabulario y conversaciones reales en inglés con partidas cortas adaptadas a tu nivel.',
  levelSelectorLabel: 'Nivel activo:',
  levelSelectorAria: 'Seleccionar nivel para los juegos',
  profileLevelBadge: (code: string) => `Tu nivel: ${code}`,
  stats: {
    totalXp: 'XP Total',
    matchesPlayed: 'Partidas',
    avgAccuracy: 'Precisión media',
    correctAnswers: 'Aciertos totales',
  },
  difficultyBadges: {
    basico: 'Básico · A1–A2',
    intermedio: 'Intermedio · B1–B2',
    avanzado: 'Avanzado · C1–C2',
  } satisfies Record<GameDifficultyTier, string>,
  cards: {
    'sentence-builder': {
      title: 'Sentence Builder',
      tag: 'Gramática y orden',
      description:
        'Ordena palabras para construir oraciones afirmativas, negativas y preguntas con dificultad progresiva.',
      difficultyLabel: 'Progresiva (5–8 rondas)',
      cta: 'Comenzar',
    },
    'listening-challenge': {
      title: 'Listening Challenge',
      tag: 'Oído y dictado',
      description:
        'Escucha palabras y frases reales en inglés a velocidad normal o lenta, elige la respuesta o escríbelas.',
      difficultyLabel: 'Adaptativa por audio',
      cta: 'Comenzar',
    },
    'word-match': {
      title: 'Word Match',
      tag: 'Agilidad y memoria',
      description:
        'Relaciona inglés-español, conceptos visuales y expresiones idiomáticas contra el cronómetro.',
      difficultyLabel: 'Contrarreloj (6 tableros)',
      cta: 'Comenzar',
    },
    'real-life-conversations': {
      title: 'Real Life Conversations',
      tag: 'Situaciones reales',
      description:
        'Simula diálogos cotidianos eligiendo o escribiendo tus respuestas y recibe evaluación gramatical al instante.',
      difficultyLabel: '6 situaciones interactivas',
      cta: 'Comenzar',
    },
  } satisfies Record<
    GameId,
    {
      title: string;
      tag: string;
      description: string;
      difficultyLabel: string;
      cta: string;
    }
  >,
  bestXpBadge: (xp: number) => `Mejor: ${xp} XP`,
  playedCountBadge: (count: number) =>
    count === 1 ? '1 partida' : `${count} partidas`,
  history: {
    heading: 'Historial de partidas',
    empty:
      'Todavía no jugaste ninguna partida. Elige uno de los cuatro juegos de arriba para ganar tus primeros XP.',
    correctShort: (correct: number, wrong: number) =>
      `✓ ${correct} · ✗ ${wrong}`,
    accuracyShort: (pct: number) => `${pct}% precisión`,
    durationShort: (secs: number) =>
      secs < 60 ? `${secs}s` : `${Math.floor(secs / 60)}m ${secs % 60}s`,
  },
  hud: {
    exitAria: 'Salir del juego y volver a Juegos',
    roundCounter: (current: number, total: number) =>
      `Ejercicio ${current} de ${total}`,
    xpLive: (xp: number) => `${xp} XP`,
    accuracyLive: (pct: number) => `${pct}%`,
    timerAria: 'Tiempo transcurrido',
    resumedNotice: 'Partida restaurada donde la dejaste',
    restartSession: 'Reiniciar partida',
  },
  feedback: {
    correctTitle: '¡Respuesta correcta!',
    wrongTitle: 'Revisemos este ejercicio',
    expectedAnswerLabel: 'Respuesta correcta:',
    translationLabel: 'Traducción al español:',
    explanationLabel: 'Explicación gramatical:',
    checkButton: 'Comprobar',
    nextButton: 'Siguiente ejercicio',
    finishButton: 'Ver resultados',
    listenAnswerButton: 'Escuchar',
  },
  results: {
    completedBadge: 'Partida completada',
    title: '¡Excelente entrenamiento!',
    xpEarnedLabel: 'XP Ganados',
    accuracyLabel: 'Precisión',
    correctLabel: 'Correctas',
    incorrectLabel: 'Incorrectas',
    timeLabel: 'Tiempo',
    scoreLabel: 'Puntuación',
    savedCloudNotice: 'Progreso y XP guardados en tu cuenta',
    savedLocalNotice:
      'Progreso guardado en este dispositivo (inicia sesión para respaldarlo en la nube)',
    playAgainButton: 'Jugar otra partida',
    backToLobbyButton: 'Volver a Juegos',
  },
  sentenceBuilder: {
    instruction: 'Ordena las palabras para formar una oración correcta:',
    meaningHintLabel: 'Significado en español',
    emptyTrayHint: 'Toca las palabras disponibles abajo para armar la oración',
    availableWordsLabel: 'Palabras disponibles',
    clearAllButton: 'Limpiar todo',
    sentenceTypes: {
      affirmative: 'Oración afirmativa',
      negative: 'Oración negativa',
      question: 'Pregunta',
      complex: 'Estructura compuesta',
    },
  },
  listening: {
    playNormalAria: 'Escuchar audio a velocidad normal',
    playNormalLabel: 'Repetir',
    playSlowAria: 'Escuchar audio a velocidad lenta',
    playSlowLabel: 'Lento',
    modeMultipleChoice: 'Opción múltiple',
    modeDictation: 'Dictado',
    dictationPlaceholder: 'Escribe en inglés exactamente lo que escuchas...',
  },
  wordMatch: {
    categories: {
      en_es: 'Inglés ↔ Español',
      word_visual: 'Palabras ↔ Imágenes',
      idiom_meaning: 'Expresiones ↔ Significados',
    },
    boardProgress: (matched: number, total: number) =>
      `${matched} de ${total} pares conectados`,
    scoreLive: (pts: number) => `${pts} pts`,
    comboBadge: (streak: number) => `Racha x${streak}`,
    boardClearedTitle: '¡Tablero completado!',
    boardMistakesNote: (mistakes: number) =>
      mistakes === 0
        ? '¡Sin errores en este tablero!'
        : mistakes === 1
          ? 'Completado con 1 error'
          : `Completado con ${mistakes} errores`,
  },
  conversations: {
    chooseScenarioHeading: 'Elige una situación real',
    chooseScenarioSubtitle:
      'Cada conversación evalúa tu gramática y continúa según lo que respondas.',
    startScenarioCta: 'Iniciar conversación',
    changeScenarioButton: 'Cambiar situación',
    contextLabel: 'Contexto de la situación',
    showTranslation: 'Ver traducción',
    hideTranslation: 'Ocultar traducción',
    yourResponseHeading: 'Tu respuesta en inglés',
    writeInputPlaceholder: 'Escribe tu respuesta en inglés...',
    scenarios: {
      'meeting-someone': 'Conocer a alguien',
      'at-the-gym': 'En el gimnasio',
      'ordering-food': 'Pedir comida',
      shopping: 'De compras',
      'making-plans': 'Hacer planes',
      'talking-with-friends': 'Charlar con amigos',
    } satisfies Record<ConversationScenarioSlug, string>,
  },
} as const;

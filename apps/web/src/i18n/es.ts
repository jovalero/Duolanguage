export const es = {
  appName: 'Duolanguage',
  nav: {
    mainAriaLabel: 'Navegación principal',
    mobileAriaLabel: 'Navegación inferior principal',
    homeAriaLabel: (levelCode: string, shortProgress: string) =>
      `Duolanguage, nivel ${levelCode}, avance ${shortProgress}. Ir a Aprender`,
    tabs: {
      learn: 'Aprender',
      cards: 'Fichas',
      notes: 'Notas',
      grammar: 'Gramática',
      games: 'Juegos',
    },
  },
  header: {
    lessonsWord: 'lecciones',
    saveProgress: 'Guardar progreso',
    streakTitle: 'Racha de días seguidos practicando',
    streakAriaLabel: (days: number) =>
      days === 1
        ? 'Racha actual: 1 día seguido'
        : `Racha actual: ${days} días seguidos`,
    dailyGoalTitle: 'Meta diaria',
    dailyGoalAriaLabel: (completed: number, target: number, pct: number) =>
      `Meta diaria: ${completed} de ${target} lección completada hoy (${pct}%)`,
    dailyGoalCompleted: '¡Meta diaria cumplida!',
    dailyGoalPending: 'Completa 1 lección hoy para cumplir tu meta',
    dailyGoalCounter: (completed: number, target: number, pct: number) =>
      `${completed}/${target} lección hoy · ${pct}%`,
    accountMenuAriaLabel: (email: string) => `Menú de cuenta (${email})`,
    accountSignedInAs: 'Sesión iniciada',
    darkModeEnable: 'Activar modo oscuro',
    darkModeDisable: 'Cambiar a modo claro',
    darkModeLabel: 'Modo oscuro',
    darkModeOn: 'Activo',
    darkModeOff: 'Inactivo',
    menuProfile: 'Perfil',
    menuSettings: 'Ajustes',
    menuSignOut: 'Cerrar sesión',
  },
  comingSoon: {
    badge: 'Próximamente',
    backToLearn: 'Volver a Aprender',
    sections: {
      cards: {
        title: 'Fichas',
        description:
          'Aquí podrás repasar el vocabulario de tus lecciones con tarjetas tipo Anki y repetición espaciada (FSRS).',
      },
      grammar: {
        title: 'Gramática',
        description:
          'Aquí verás qué puntos de gramática ya dominas, cuáles estás aprendiendo y cuáles te faltan practicar.',
      },
      games: {
        title: 'Juegos',
        description:
          'Aquí encontrarás prácticas rápidas para entrenar vocabulario, oído y agilidad en inglés.',
      },
      profile: {
        title: 'Perfil',
        description:
          'Aquí podrás consultar tus estadísticas de estudio, nivel actual y logros por unidad.',
      },
      settings: {
        title: 'Ajustes',
        description:
          'Aquí podrás configurar tu límite diario de fichas nuevas, audio automático y preferencias de estudio.',
      },
    },
  },
  flashcards: {
    title: 'Fichas Anki (FSRS)',
    subtitle: 'Lee en español, escribe su traducción al inglés y entrena tu memoria a largo plazo.',
    starterPackNote:
      'Desbloqueamos las palabras de tu primera lección para empezar hoy. Cada lección que completes sumará sus tarjetas automáticamente.',
    guestModeNote:
      'Modo invitado: tus repasos se guardan en este navegador. Crea tu cuenta para respaldar tu mazo FSRS en la nube.',
    statsDue: 'Para repasar',
    statsNew: 'Nuevas hoy',
    statsDeck: 'En tu mazo',
    statsDone: 'Repasadas hoy',
    promptInstruction: 'Traduce y escribe en inglés:',
    inputPlaceholder: 'Escribe aquí en inglés...',
    checkButton: 'Comprobar',
    revealButton: 'Ver respuesta',
    buryButton: 'Dejar para mañana',
    showHintButton: 'Ver oración de contexto',
    perfectTitle: '¡Perfecto!',
    nearTitle: (errors: number) =>
      errors === 1
        ? '¡Casi perfecto! (1 detalle de escritura)'
        : `¡Casi perfecto! (${errors} detalles de escritura)`,
    wrongTitle: 'Más de 2 errores — revisa la escritura',
    revealedTitle: 'Respuesta mostrada',
    actualSpellingLabel: 'Así se escribe en realidad:',
    youWroteLabel: 'Escribiste:',
    ratePrompt: '¿Qué tan bien la recordaste? (FSRS programa el próximo repaso)',
    ratings: {
      1: 'Otra vez',
      2: 'Difícil',
      3: 'Bien',
      4: 'Fácil',
    },
    stateBadges: {
      0: 'Nueva',
      1: 'Aprendiendo',
      2: 'Repaso',
      3: 'Reaprendiendo',
    },
    posLabels: {
      noun: 'Sustantivo',
      verb: 'Verbo',
      adjective: 'Adjetivo',
      adverb: 'Adverbio',
      pronoun: 'Pronombre',
      preposition: 'Preposición',
      conjunction: 'Conjunción',
      interjection: 'Interjección',
      determiner: 'Determinante',
      phrase: 'Expresión',
      number: 'Número',
    } as Record<string, string>,
    doneHeading: '¡Sesión del día completada!',
    doneSubtitle:
      'No tienes más tarjetas pendientes por hoy. El algoritmo FSRS volverá a mostrártelas justo antes de que las olvides.',
    practiceExtraButton: 'Practicar 10 tarjetas más',
    adjustSettingsLink: 'Ajustar límite diario en Configuración › Fichas',
    listenAria: 'Escuchar pronunciación en inglés',
  },
} as const;

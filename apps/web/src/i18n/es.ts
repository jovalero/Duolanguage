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
} as const;

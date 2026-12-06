import type {
  GrammarFilter,
  GrammarSortOrder,
  MasteryState,
} from '@duolanguage/shared';

export const grammarEs = {
  pageTitle: 'Mi gramática',
  pageSubtitle:
    'Consulta qué estructuras dominas, cuáles estás practicando y qué te falta del nivel.',
  levelSelectorAria: 'Selector de nivel MCER en Mi gramática',
  officialBadge: 'Oficial',
  betaBadge: 'Beta',
  guestLockedLevelTitle: (code: string) =>
    `El nivel ${code} requiere iniciar sesión`,
  guestLockedLevelBody:
    'El Modo Invitado incluye acceso completo a A1. Crea tu cuenta gratis para desbloquear A2 a C1 y sincronizar tu gramática.',
  guestLockedLevelCta: 'Iniciar sesión / Crear cuenta',
  guestRibbonText: 'Crea tu cuenta para guardar tu progreso de gramática',
  guestRibbonCta: 'Guardar progreso',
  offlineBanner: 'Sin conexión: mostrando los últimos datos guardados',
  emptyPracticeBanner:
    'Todavía no practicaste este nivel. Completa una lección o toca un punto para practicarlo.',
  missingDbBanner: 'Falta actualizar la base de datos',
  errorTitle: 'No pudimos cargar tu progreso de gramática',
  errorBody:
    'Verifica tu conexión a internet e intenta nuevamente en unos segundos.',
  retryButton: 'Reintentar',
  summaryHeading: 'Dominio del nivel',
  summaryMasteredOfTotal: (mastered: number, total: number) =>
    `${mastered} de ${total} dominados`,
  summaryBarAria: (
    mastered: number,
    learning: number,
    notStarted: number,
    total: number
  ) =>
    `Progreso de gramática: ${mastered} dominados, ${learning} aprendiendo y ${notStarted} nuevos de ${total} puntos`,
  summarySegments: {
    mastered: 'Dominados',
    learning: 'Aprendiendo',
    not_started: 'Nuevos',
  },
  filtersAria: 'Filtrar puntos de gramática',
  filters: {
    todos: 'Todos',
    pendientes: 'Pendientes',
    dominados: 'Dominados',
  } satisfies Record<GrammarFilter, string>,
  sortLabel: 'Orden:',
  sortAria: 'Ordenar puntos de gramática',
  sorts: {
    curriculo: 'Currículo',
    debiles: 'Más débiles primero',
  } satisfies Record<GrammarSortOrder, string>,
  states: {
    new: 'Nuevo',
    learning: 'Aprendiendo',
    mastered: 'Dominado',
  } satisfies Record<MasteryState, string>,
  accuracyValue: (pct: number | null) =>
    pct === null ? 'Sin precisión aún' : `${pct}% precisión`,
  accuracyShort: (pct: number | null) => (pct === null ? '—' : `${pct}%`),
  hitsTowardsMastery: (correct: number) =>
    `${Math.min(Math.max(0, correct), 5)} de 5 aciertos`,
  lastPracticedPrefix: (relative: string | null) =>
    relative ? `Última práctica: ${relative}` : 'Sin práctica registrada',
  noFilteredPoints: {
    todos: 'No hay puntos de gramática cargados en este nivel.',
    pendientes: '¡Excelente! No tienes puntos pendientes en este nivel.',
    dominados:
      'Todavía no tienes puntos dominados en este nivel. Alcanza 5 aciertos con 80% de precisión para dominar tu primer punto.',
  } satisfies Record<GrammarFilter, string>,
  detail: {
    closeAria: 'Cerrar detalle del punto gramatical',
    selectPromptTitle: 'Selecciona un punto de gramática',
    selectPromptBody:
      'Toca cualquier tarjeta de la lista para ver su explicación, escuchar ejemplos y lanzar una práctica enfocada.',
    masteryRule:
      'Para dominar este punto: 5 aciertos con 80% de precisión',
    statsCorrect: 'Aciertos',
    statsIncorrect: 'Errores',
    statsAccuracy: 'Precisión',
    explanationHeading: 'Explicación y ejemplos',
    loadingDetail: 'Cargando explicación y ejemplos...',
    detailError: 'No pudimos cargar la explicación de este punto.',
    viewInLesson: 'Ver en la lección',
    viewInLessonSub: (unitPos: number | null, lessonPos: number | null, title: string) =>
      unitPos !== null && lessonPos !== null
        ? `Lección ${unitPos}.${lessonPos}: ${title}`
        : title,
    practiceButton: 'Practicar este punto',
    loadingPracticeButton: 'Preparando práctica...',
    noExercisesNotice: 'Todavía no hay ejercicios para este punto',
    curriculumBadge: (order: number) => `Punto #${order}`,
  },
  practice: {
    badgeLabel: 'Práctica dirigida',
    completedTitle: '¡Práctica completada!',
    completedSubtitle: (correct: number, total: number) =>
      `Respondiste ${correct} de ${total} intentos correctamente en esta sesión.`,
    stateChangedLabel: 'Cambio de estado',
    stateUnchangedLabel: 'Estado actual',
    backToListButton: 'Volver a la lista',
    practiceAgainButton: 'Practicar otra vez',
  },
} as const;

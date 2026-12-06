import type { SupportCategory, SupportStatus, EntitlementCode } from '@duolanguage/shared';
import type { AvatarKey, LearningGoalCode, SearchableFaqItem } from '@/lib/account';

export interface AccountFaqItem extends SearchableFaqItem {
  id: string;
  category: string;
  question: string;
  answer: string;
  keywords: readonly string[];
}

export const AVATAR_OPTIONS: ReadonlyArray<{
  key: AvatarKey;
  label: string;
  symbol: string;
}> = [
  { key: 'owl', label: 'Búho', symbol: '🦉' },
  { key: 'book', label: 'Libro', symbol: '📘' },
  { key: 'compass', label: 'Brújula', symbol: '🧭' },
  { key: 'sparkles', label: 'Estrella', symbol: '✨' },
  { key: 'flame', label: 'Llama', symbol: '🔥' },
  { key: 'award', label: 'Medalla', symbol: '🏅' },
  { key: 'globe', label: 'Mundo', symbol: '🌎' },
  { key: 'graduation', label: 'Birrete', symbol: '🎓' },
] as const;

export const COMMON_TIMEZONES: readonly string[] = [
  'America/Argentina/Buenos_Aires',
  'America/Mexico_City',
  'America/Bogota',
  'America/Lima',
  'America/Santiago',
  'America/Montevideo',
  'America/Caracas',
  'America/New_York',
  'Europe/Madrid',
  'UTC',
] as const;

export const COUNTRY_OPTIONS: ReadonlyArray<{
  code: string;
  label: string;
  defaultTimezone: string;
}> = [
  { code: 'AR', label: 'Argentina', defaultTimezone: 'America/Argentina/Buenos_Aires' },
  { code: 'MX', label: 'México', defaultTimezone: 'America/Mexico_City' },
  { code: 'CO', label: 'Colombia', defaultTimezone: 'America/Bogota' },
  { code: 'ES', label: 'España', defaultTimezone: 'Europe/Madrid' },
  { code: 'CL', label: 'Chile', defaultTimezone: 'America/Santiago' },
  { code: 'PE', label: 'Perú', defaultTimezone: 'America/Lima' },
  { code: 'UY', label: 'Uruguay', defaultTimezone: 'America/Montevideo' },
  { code: 'VE', label: 'Venezuela', defaultTimezone: 'America/Caracas' },
  { code: 'EC', label: 'Ecuador', defaultTimezone: 'America/Bogota' },
  { code: 'BO', label: 'Bolivia', defaultTimezone: 'America/Caracas' },
  { code: 'PY', label: 'Paraguay', defaultTimezone: 'America/Santiago' },
  { code: 'CR', label: 'Costa Rica', defaultTimezone: 'America/Mexico_City' },
  { code: 'DO', label: 'República Dominicana', defaultTimezone: 'America/Caracas' },
  { code: 'GT', label: 'Guatemala', defaultTimezone: 'America/Mexico_City' },
  { code: 'PA', label: 'Panamá', defaultTimezone: 'America/Bogota' },
  { code: 'US', label: 'Estados Unidos', defaultTimezone: 'America/New_York' },
  { code: 'BR', label: 'Brasil', defaultTimezone: 'America/Argentina/Buenos_Aires' },
  { code: 'OT', label: 'Otro país', defaultTimezone: 'UTC' },
] as const;

export const LEARNING_GOAL_OPTIONS: ReadonlyArray<{
  code: LearningGoalCode;
  label: string;
}> = [
  { code: 'travel', label: 'Viajes y turismo' },
  { code: 'work', label: 'Trabajo y carrera profesional' },
  { code: 'studies', label: 'Estudios o exámenes oficiales' },
  { code: 'relocation', label: 'Vivir o emigrar al exterior' },
  { code: 'culture', label: 'Películas, series y cultura' },
  { code: 'other', label: 'Crecimiento personal' },
] as const;

export const HELP_FAQS: readonly AccountFaqItem[] = [
  {
    id: 'install-iphone',
    category: 'Instalación',
    question: '¿Cómo instalo Duolanguage en iPhone o iPad?',
    answer:
      'Abre Duolanguage desde Safari, toca el botón Compartir (cuadrado con flecha hacia arriba), desliza hacia abajo y elige «Agregar a inicio». Confirma tocando «Agregar» para abrirla como aplicación de pantalla completa.',
    keywords: ['ios', 'safari', 'iphone', 'ipad', 'pantalla de inicio', 'app'],
  },
  {
    id: 'install-android',
    category: 'Instalación',
    question: '¿Cómo instalo Duolanguage en Android?',
    answer:
      'Abre Duolanguage en Chrome, pulsa el aviso «Instalar» o abre el menú de tres puntos arriba a la derecha y selecciona «Instalar aplicación» (o «Agregar a la pantalla principal»).',
    keywords: ['android', 'chrome', 'pwa', 'instalar', 'celular'],
  },
  {
    id: 'audio-accent',
    category: 'Audio',
    question: '¿Puedo cambiar entre inglés estadounidense y británico?',
    answer:
      'Sí. En Configuración › Audio puedes elegir Automático, Inglés de EE. UU. o Inglés británico, y usar el botón «Probar voz» para escuchar cómo suena en tu dispositivo.',
    keywords: ['voz', 'acento', 'eeuu', 'reino unido', 'britanico', 'americano'],
  },
  {
    id: 'audio-no-sound',
    category: 'Audio',
    question: '¿Qué hago si no escucho el audio en mi teléfono?',
    answer:
      'Comprueba que el celular no esté en modo silencio, sube el volumen multimedia y verifica en el sistema que tengas instalada una voz de texto a voz en inglés (en iPhone o Android). Luego prueba otra vez con «Probar voz» en Configuración.',
    keywords: ['sonido', 'mudo', 'tts', 'escuchar', 'silencio'],
  },
  {
    id: 'change-email',
    category: 'Cuenta',
    question: '¿Cómo cambio el correo de mi cuenta?',
    answer:
      'Ve a Configuración › Cuenta, ingresa tu nuevo correo y pulsa «Guardar correo». Te enviaremos un enlace de confirmación a tu nueva dirección para completar el cambio.',
    keywords: ['email', 'correo', 'actualizar correo'],
  },
  {
    id: 'change-password',
    category: 'Cuenta',
    question: '¿Cómo cambio mi contraseña?',
    answer:
      'Entra a Configuración › Cuenta › Cambiar contraseña, escribe una contraseña de al menos 8 caracteres, confírmala y guarda los cambios.',
    keywords: ['clave', 'password', 'seguridad'],
  },
  {
    id: 'delete-account',
    category: 'Cuenta',
    question: '¿Cómo elimino mi cuenta y todos mis datos?',
    answer:
      'En Configuración › Cuenta, al final de la sección verás «Eliminar cuenta». Antes te recomendamos exportar tus datos desde Privacidad. Al confirmar, se borran tu perfil, historial de lecciones, gramática y fichas.',
    keywords: ['borrar cuenta', 'baja', 'eliminar datos', 'privacidad'],
  },
  {
    id: 'flashcards-fsrs',
    category: 'Fichas',
    question: '¿Cómo funcionan las fichas con repetición espaciada (FSRS)?',
    answer:
      'Cuando completas una lección se agregan tarjetas de vocabulario. Cada vez que calificas una ficha (Otra vez, Difícil, Bien o Fácil), el algoritmo FSRS calcula el momento óptimo para volver a mostrártela antes de olvidarla.',
    keywords: ['anki', 'repeticion', 'tarjetas', 'fsrs', 'memoria'],
  },
  {
    id: 'flashcards-limits',
    category: 'Fichas',
    question: '¿Cuántas fichas nuevas aparecen por día y dónde se ajusta?',
    answer:
      'Por defecto ves 15 tarjetas nuevas al día, pero en Configuración › Fichas puedes ajustarlo entre 5 y 50, además de definir el límite máximo de repasos diarios y si quieres ver tarjetas inversas.',
    keywords: ['limite', 'nuevas por dia', 'repasos', 'configuracion'],
  },
  {
    id: 'grammar-mastery',
    category: 'Gramática',
    question: '¿Cuándo se considera «dominado» un punto de gramática?',
    answer:
      'Un punto pasa a estado Dominado cuando acumulas al menos 5 aciertos y un 80% o más de precisión en ejercicios vinculados a esa regla. Con menos intentos aparece como Aprendiendo.',
    keywords: ['mi gramatica', 'reglas', 'precisión', 'aprendiendo'],
  },
  {
    id: 'lesson-pass',
    category: 'Lecciones',
    question: '¿Con qué porcentaje apruebo una lección o el examen de nivel?',
    answer:
      'Las lecciones regulares se completan con 70% o más de aciertos y desbloquean la siguiente. El examen final de cada nivel requiere 80% o más para aprobar.',
    keywords: ['aprobar', 'porcentaje', 'examen', 'desbloquear'],
  },
  {
    id: 'streak-rules',
    category: 'Estudio',
    question: '¿Cómo se calcula la racha de días seguidos?',
    answer:
      'La racha suma 1 día cada vez que completas al menos una lección en la fecha local configurada en tu zona horaria. Tu mejor marca histórica queda guardada como racha más larga.',
    keywords: ['racha', 'dias seguidos', 'zona horaria', 'meta diaria'],
  },
  {
    id: 'guest-sync',
    category: 'Cuenta',
    question: 'Empecé como invitado, ¿pierdo mi progreso al registrarme?',
    answer:
      'No. Al iniciar sesión o crear tu cuenta desde «Guardar progreso», las lecciones completadas y la racha guardadas en ese navegador se sincronizan automáticamente con tu cuenta.',
    keywords: ['invitado', 'guardar progreso', 'sincronizar'],
  },
  {
    id: 'reset-level',
    category: 'Privacidad',
    question: '¿Qué pasa si reinicio un nivel en Privacidad?',
    answer:
      'Se borran tu progreso de lecciones, intentos, dominio gramatical y tarjetas de ese nivel para empezar desde cero. Los demás niveles y tu cuenta permanecen intactos.',
    keywords: ['reiniciar', 'borrar progreso', 'empezar de nuevo'],
  },
  {
    id: 'export-json',
    category: 'Privacidad',
    question: '¿Qué incluye la exportación de datos en JSON?',
    answer:
      'Descarga un archivo JSON con tu perfil, progreso por lección, dominio de gramática, historial de repasos, intentos, mensajes de soporte y beneficios canjeados.',
    keywords: ['exportar', 'descargar', 'json', 'respaldo'],
  },
  {
    id: 'redeem-coupon',
    category: 'Cupones',
    question: '¿Por qué mi código de cupón da error?',
    answer:
      'Un código puede ser inválido por un error de escritura, por haber vencido, haber alcanzado su límite o ya haber sido canjeado en tu cuenta. Tras 10 intentos fallidos en una hora, el canje se bloquea temporalmente por seguridad.',
    keywords: ['cupon', 'codigo', 'bloqueo', 'beta', 'premium'],
  },
  {
    id: 'invite-friends',
    category: 'Invitaciones',
    question: '¿Cómo invito amigos y qué ven del conteo?',
    answer:
      'En «Invitar a mis amigos» tienes tu código personal de 8 caracteres y un enlace directo. Quienes creen su cuenta pueden vincular tu código dentro de los primeros 7 días. Tú solo ves el número total de personas registradas, nunca sus nombres.',
    keywords: ['referidos', 'compartir', 'whatsapp', 'telegram', 'codigo'],
  },
] as const;

export const accountEs = {
  authRequiredTitle: 'Inicia sesión para ver esta sección',
  authRequiredDescription:
    'Esta sección guarda tus datos y preferencias en tu cuenta de Duolanguage.',
  authRequiredCta: 'Iniciar sesión o crear cuenta',
  backToLearn: 'Volver a Aprender',
  saveSuccess: 'Cambios guardados.',
  genericError: 'Ocurrió un error inesperado. Inténtalo de nuevo.',
  menu: {
    profile: 'Mi perfil',
    settings: 'Configuración',
    darkMode: 'Modo oscuro',
    coupon: 'Activa tu cupón',
    help: 'Ayuda',
    invite: 'Invitar a mis amigos',
    signOut: 'Salir',
  },
  signOutModal: {
    title: '¿Salir de tu cuenta?',
    description:
      'Al salir se cerrará tu sesión, se borrarán los datos locales de este navegador y se desactivarán las notificaciones en este dispositivo.',
    unsyncedWarningTitle: 'Hay datos locales sin sincronizar',
    unsyncedWarningBody: (reviewsCount: number, guestLessonsCount: number) => {
      const parts: string[] = [];
      if (reviewsCount > 0) {
        parts.push(`${reviewsCount} repaso(s) pendiente(s)`);
      }
      if (guestLessonsCount > 0) {
        parts.push(`${guestLessonsCount} lección(es) local(es)`);
      }
      return `Detectamos ${parts.join(' y ')} sin sincronizar. Si sales ahora se eliminarán de este dispositivo.`;
    },
    confirm: 'Salir de todas formas',
    confirmClean: 'Cerrar sesión',
    cancel: 'Cancelar',
    signingOut: 'Cerrando sesión...',
  },
  profile: {
    title: 'Mi perfil',
    subtitle: 'Tu avance, datos personales y constancia de estudio.',
    editProfile: 'Editar datos',
    displayNameLabel: 'Nombre y apellido',
    displayNamePlaceholder: 'Ej.: Juan Valero',
    birthDateLabel: 'Fecha de nacimiento',
    birthDateInvalid: 'Ingresa una fecha de nacimiento válida.',
    countryLabel: 'País',
    countryPlaceholder: 'Selecciona tu país',
    phoneLabel: 'Teléfono / WhatsApp (opcional)',
    phonePlaceholder: 'Ej.: +54 9 11 1234-5678',
    learningGoalLabel: 'Objetivo principal con el inglés',
    goalPlaceholder: 'Selecciona un objetivo',
    completeInfoNotice:
      'Completa tu nombre, fecha de nacimiento y país para personalizar tu cuenta.',
    addNameMenuCta: 'Completar tu nombre y datos ›',
    avatarLabel: 'Elige tu avatar',
    useInitials: 'Usar iniciales',
    saveProfile: 'Guardar perfil',
    saving: 'Guardando...',
    memberSince: 'Miembro de Duolanguage',
    currentStreakLabel: 'Racha actual',
    longestStreakLabel: 'Racha más larga',
    daysUnit: (n: number) => (n === 1 ? '1 día' : `${n} días`),
    statsHeading: 'Estadísticas generales',
    statLessons: 'Lecciones aprobadas',
    statWords: 'Palabras en estudio',
    statGrammar: 'Gramática dominada',
    statAccuracy: 'Acierto promedio',
    noAttemptsYet: 'Sin intentos',
    heatmapHeading: 'Actividad de los últimos 90 días',
    heatmapSummary: (activeDays: number, totalActions: number) =>
      `${activeDays} días activos · ${totalActions} acciones registradas`,
    heatmapLess: 'Menos',
    heatmapMore: 'Más',
    levelsHeading: 'Progreso por nivel MCER',
    comingSoonTag: 'Próximamente',
  },
  settings: {
    title: 'Configuración',
    subtitle: 'Personaliza tu cuenta, estudio, audio, accesibilidad y privacidad.',
    saveButton: 'Guardar cambios',
    saving: 'Guardando...',
    signInNotice:
      'Inicia sesión para guardar los ajustes de Cuenta, Estudio, Fichas y Privacidad en la nube. Audio, Accesibilidad y Acerca de funcionan localmente.',
    tabs: {
      account: 'Cuenta',
      study: 'Estudio',
      cards: 'Fichas',
      audio: 'Audio',
      accessibility: 'Accesibilidad',
      privacy: 'Privacidad',
      about: 'Acerca de',
    },
    account: {
      heading: 'Cuenta',
      emailLabel: 'Correo electrónico',
      emailButton: 'Actualizar correo',
      emailSent:
        'Enviamos un correo de confirmación a tu nueva dirección para completar el cambio.',
      passwordLabel: 'Nueva contraseña',
      passwordConfirmLabel: 'Confirmar nueva contraseña',
      passwordPlaceholder: 'Mínimo 8 caracteres',
      passwordButton: 'Cambiar contraseña',
      passwordMismatch: 'Las contraseñas no coinciden.',
      passwordShort: 'La contraseña debe tener al menos 8 caracteres.',
      passwordUpdated: 'Contraseña actualizada correctamente.',
      dangerHeading: 'Eliminar cuenta',
      dangerDescription:
        'Esta acción es permanente y borra tu perfil, historial de lecciones, gramática, fichas y mensajes.',
      dangerConfirmHint: 'Escribe ELIMINAR para confirmar:',
      dangerConfirmWord: 'ELIMINAR',
      dangerButton: 'Eliminar mi cuenta',
      deleting: 'Eliminando cuenta...',
    },
    study: {
      heading: 'Estudio',
      dailyGoalLabel: 'Meta diaria (lecciones por día)',
      dailyGoalHelper: 'Por defecto es 1 lección al día (anillo al 100%).',
      timezoneLabel: 'Zona horaria',
      reminderLabel: 'Recordatorio diario',
      reminderHelper: 'Recibe un aviso en la hora configurada cuando actives notificaciones.',
      reminderHourLabel: 'Hora del recordatorio',
      dayStartsAtLabel: 'Inicio del día de estudio (fichas)',
      dayStartsAtHelper: 'Hora de corte para contar el día nuevo (0 a 6 h).',
    },
    cards: {
      heading: 'Fichas (Anki / FSRS)',
      newPerDayLabel: 'Tarjetas nuevas por día',
      newPerDayHelper: 'Entre 5 y 50 tarjetas nuevas por jornada.',
      maxReviewsLabel: 'Máximo de repasos por día',
      maxReviewsHelper: 'Entre 20 y 999 repasos diarios.',
      autoplayLabel: 'Reproducir audio automáticamente',
      autoplayHelper: 'Escucha la pronunciación al mostrar la tarjeta.',
      showExampleLabel: 'Mostrar oración de ejemplo al frente',
      showExampleHelper: 'Ayuda a recordar cada palabra en contexto.',
      reverseLabel: 'Activar tarjetas inversas (español → inglés)',
      reverseHelper: 'Practica recordar y escribir la palabra en inglés.',
      mixNewLabel: 'Mezclar tarjetas nuevas con repasos',
      mixNewHelper: 'Intercala tarjetas nuevas durante la sesión de repaso.',
    },
    audio: {
      heading: 'Audio y pronunciación',
      voiceLabel: 'Acento preferido',
      voices: {
        auto: {
          label: 'Automático',
          description: 'Usa la mejor voz en inglés disponible en el dispositivo.',
        },
        us: {
          label: 'Inglés (EE. UU.)',
          description: 'Prioriza pronunciación estadounidense (en-US).',
        },
        uk: {
          label: 'Inglés británico (Reino Unido)',
          description: 'Prioriza pronunciación británica (en-GB).',
        },
      },
      testPhrase: 'Hello! Let us practice English together every day.',
      testButton: 'Probar voz',
      testing: 'Reproduciendo...',
    },
    accessibility: {
      heading: 'Accesibilidad',
      darkModeLabel: 'Modo oscuro',
      darkModeHelper:
        'Oscurece los fondos y mejora la comodidad visual en ambientes con poca luz.',
      reduceMotionLabel: 'Reducir movimiento',
      reduceMotionHelper: 'Minimiza animaciones y transiciones en toda la interfaz.',
      textSizeLabel: 'Tamaño de texto',
      textSizes: {
        normal: 'Normal',
        large: 'Grande',
        xlarge: 'Muy grande',
      },
    },
    privacy: {
      heading: 'Privacidad y datos',
      exportTitle: 'Exportar mis datos en JSON',
      exportDescription:
        'Descarga una copia completa de tu perfil, lecciones, gramática, fichas, intentos, cupones y soporte.',
      exportButton: 'Descargar datos (.json)',
      exporting: 'Generando archivo...',
      resetTitle: 'Reiniciar un nivel',
      resetDescription:
        'Borra únicamente el progreso de lecciones, intentos, gramática y fichas del nivel elegido.',
      resetLevelLabel: 'Nivel a reiniciar',
      resetButton: 'Reiniciar nivel',
      resetConfirmTitle: (levelCode: string) =>
        `¿Seguro que quieres reiniciar el nivel ${levelCode}?`,
      resetConfirmBody:
        'Perderás las lecciones completadas y estadísticas de ese nivel. Esta acción no se puede deshacer.',
      resetConfirmButton: 'Sí, reiniciar nivel',
      resetDone: (levelCode: string) =>
        `Nivel ${levelCode} reiniciado correctamente.`,
    },
    about: {
      heading: 'Acerca de Duolanguage',
      versionLabel: 'Versión web PWA',
      versionValue: '0.1.0 · Inglés MCER (A1–C1)',
      updateTitle: 'Actualizar la aplicación',
      updateDescription:
        'Busca una versión más reciente en segundo plano y recarga los archivos locales.',
      updateButton: 'Actualizar la app',
      updating: 'Buscando actualización...',
      updateDone: 'Aplicación actualizada con la versión más reciente.',
      installTitle: 'Instalar la app en tu dispositivo',
      installInstalled: 'Ya estás usando Duolanguage instalada como app.',
      installButton: 'Instalar la app',
      installIosSteps: [
        'Toca el botón Compartir en la barra de Safari.',
        'Selecciona «Agregar a inicio».',
        'Pulsa «Agregar» para usarla a pantalla completa.',
      ],
      installGenericHint:
        'Abre el menú del navegador y elige «Instalar aplicación» o «Agregar a pantalla de inicio».',
    },
  },
  coupon: {
    title: 'Activa tu cupón',
    subtitle: 'Ingresa un código promocional o de acceso anticipado.',
    inputLabel: 'Código de cupón',
    inputPlaceholder: 'Ej.: BETA2026',
    submitButton: 'Canjear cupón',
    submitting: 'Validando...',
    successMessage: (entitlementLabel: string) =>
      `¡Cupón activado! Se habilitó el beneficio: ${entitlementLabel}.`,
    invalidGenericError:
      'No pudimos validar ese cupón. Verificá que esté bien escrito o que siga vigente.',
    tooManyAttemptsError:
      'Alcanzaste el límite de 10 intentos fallidos en una hora. Inténtalo nuevamente más tarde.',
    entitlementsTitle: 'Tus beneficios',
    noEntitlements: 'Todavía no tienes beneficios activos en tu cuenta.',
    entitlementLabels: {
      beta_access: 'Acceso Beta',
      premium: 'Premium',
    } as Record<EntitlementCode, string>,
    activeBadge: 'Activo',
    expiredBadge: 'Vencido',
    noExpiration: 'Sin vencimiento',
    expiresOn: (dateText: string) => `Vence el ${dateText}`,
    historyTitle: 'Historial de canjes',
    noHistory: 'Aún no canjeaste ningún cupón.',
    historyEntry: 'Cupón canjeado',
  },
  help: {
    title: 'Ayuda y preguntas frecuentes',
    subtitle: 'Encuentra respuestas rápidas o escríbenos si necesitas soporte.',
    searchPlaceholder: 'Buscar en las 17 preguntas frecuentes (ej.: iPhone, audio, fichas)...',
    faqCount: (shown: number, total: number) =>
      shown === total
        ? `${total} preguntas frecuentes`
        : `${shown} de ${total} preguntas`,
    noFaqResults:
      'No encontramos preguntas con ese término. Prueba otra palabra o envíanos un mensaje abajo.',
    contactTitle: 'Formulario de contacto',
    contactSubtitle: 'Límite de envío: hasta 5 mensajes por hora por cuenta.',
    contactSignInNote:
      'Inicia sesión para enviarnos un mensaje de soporte asociado a tu cuenta.',
    categoryLabel: 'Tema',
    categories: {
      cuenta: 'Cuenta y acceso',
      lecciones: 'Lecciones y examen',
      fichas: 'Fichas (FSRS)',
      audio: 'Audio y pronunciación',
      instalacion: 'Instalación (PWA)',
      sugerencia: 'Sugerencia de mejora',
      otro: 'Otro tema',
    } as Record<SupportCategory, string>,
    emailLabel: 'Correo de contacto (opcional)',
    messageLabel: 'Tu consulta',
    messagePlaceholder:
      'Cuéntanos qué ocurrió o qué necesitas (entre 10 y 2000 caracteres)...',
    submitButton: 'Enviar mensaje',
    sending: 'Enviando...',
    sentSuccess: 'Mensaje enviado. Nuestro equipo lo revisará pronto.',
    minLengthError: 'Escribe al menos 10 caracteres para que podamos ayudarte mejor.',
    rateLimitError:
      'Alcanzaste el máximo de 5 mensajes por hora. Inténtalo más tarde.',
    myMessagesTitle: 'Tus mensajes recientes',
    noMessages: 'Todavía no enviaste mensajes de soporte.',
    statusLabels: {
      new: 'Nuevo',
      read: 'Leído',
      answered: 'Respondido',
    } as Record<SupportStatus, string>,
  },
  invite: {
    title: 'Invitar a mis amigos',
    subtitle:
      'Comparte tu enlace personal. Solo verás cuántas personas se registraron, nunca sus nombres.',
    statsLabel: 'Amigos que se registraron con tu código',
    statsHelper: (count: number) =>
      count === 1
        ? '1 persona creó su cuenta usando tu invitación.'
        : `${count} personas crearon su cuenta usando tu invitación.`,
    privacyBadge: 'Privacidad protegida · Sin nombres ni correos',
    codeLabel: 'Tu código personal',
    linkLabel: 'Tu enlace de invitación',
    copyCode: 'Copiar código',
    copyLink: 'Copiar enlace',
    copied: '¡Copiado!',
    shareNative: 'Compartir',
    shareWhatsApp: 'WhatsApp',
    shareTelegram: 'Telegram',
    shareEmail: 'Correo',
    shareMessage: '¡Practiquemos inglés juntos paso a paso en Duolanguage!',
    shareSubject: 'Te invito a aprender inglés en Duolanguage',
    claimTitle: '¿Te invitó alguien?',
    claimDescription:
      'Puedes ingresar el código de 8 caracteres de tu amigo dentro de los primeros 7 días desde que creaste tu cuenta.',
    claimPlaceholder: 'Código de 8 caracteres',
    claimButton: 'Aplicar código',
    claiming: 'Aplicando...',
    claimSuccess: '¡Listo! Quedó registrada la invitación de tu amigo.',
    claimTooLate:
      'Solo se puede cargar un código de invitación dentro de los 7 días de crear tu cuenta.',
    claimInvalid: 'Ese código no existe o pertenece a tu propia cuenta.',
  },
} as const;

/** Expected Do Not Disturb FAQ copy, written out so a reworded catalog fails the tests. */

export const DND_LANGUAGES = ['en', 'pt-BR', 'es-419', 'es-ES', 'ja'] as const;
export type DndLanguage = (typeof DND_LANGUAGES)[number];

export const DND_QUESTION: Record<DndLanguage, string> = {
  en: 'How do I keep calls from interrupting a round or a match?',
  'pt-BR': 'Como evito que ligações interrompam um round ou uma luta?',
  'es-419': '¿Cómo evito que las llamadas interrumpan un round o un combate?',
  'es-ES': '¿Cómo evito que las llamadas interrumpan un round o un combate?',
  ja: '電話でラウンドや試合が中断されないようにするには？',
};

export const DND_IPHONE_ANSWER: Record<DndLanguage, string> = {
  en: "Try turning on Do Not Disturb before class or a tournament. Swipe down from the top-right corner, tap Focus, then Do Not Disturb. It silences most calls and notifications, which can help keep the timer and scoreboard undisturbed. It's worth a quick test on your phone before a big event. Turn it off when you're done.",
  'pt-BR':
    'Experimente ativar o Não Perturbe antes da aula ou de um torneio. Deslize para baixo a partir do canto superior direito, toque em Foco e depois em Não Perturbe. Ele silencia a maioria das ligações e notificações, o que pode ajudar a manter o cronômetro e o placar sem interrupções. Vale a pena fazer um teste rápido no seu celular antes de um evento importante. Desative quando terminar.',
  'es-419':
    'Prueba activar No molestar antes de la clase o de un torneo. Desliza hacia abajo desde la esquina superior derecha, toca Enfoque y luego No molestar. Silencia la mayoría de las llamadas y notificaciones, lo que puede ayudar a que nada interrumpa el temporizador ni el marcador. Vale la pena hacer una prueba rápida en tu teléfono antes de un evento importante. Desactívalo cuando termines.',
  'es-ES':
    'Prueba a activar No molestar antes de la clase o de un torneo. Desliza hacia abajo desde la esquina superior derecha, toca Modos y luego No molestar. Silencia la mayoría de las llamadas y notificaciones, lo que puede ayudar a que nada interrumpa el temporizador ni el marcador. Merece la pena hacer una prueba rápida en tu móvil antes de un evento importante. Desactívalo cuando acabes.',
  ja: 'クラスや大会の前に、おやすみモードをオンにしてみてください。画面の右上隅から下にスワイプし、「集中モード」をタップしてから「おやすみモード」をタップします。ほとんどの電話や通知が鳴らなくなるので、タイマーやスコアボードが邪魔されにくくなります。大事なイベントの前に、お使いのスマートフォンで一度試しておくと安心です。終わったらオフに戻してください。',
};

export const DND_WEBSITE_ANSWER: Record<DndLanguage, string> = {
  en: "Try turning on Do Not Disturb before class or a tournament. On iPhone, swipe down from the top-right corner and tap Focus, then Do Not Disturb. On Android, swipe down from the top and tap Do Not Disturb. It silences most calls and notifications, which can help keep the timer and scoreboard undisturbed. It's worth a quick test on your phone before a big event. Turn it off when you're done.",
  'pt-BR':
    'Experimente ativar o Não Perturbe antes da aula ou de um torneio. No iPhone, deslize para baixo a partir do canto superior direito, toque em Foco e depois em Não Perturbe. No Android, deslize para baixo a partir da parte de cima da tela e toque em Não perturbe. Ele silencia a maioria das ligações e notificações, o que pode ajudar a manter o cronômetro e o placar sem interrupções. Vale a pena fazer um teste rápido no seu celular antes de um evento importante. Desative quando terminar.',
  'es-419':
    'Prueba activar No molestar antes de la clase o de un torneo. En iPhone, desliza hacia abajo desde la esquina superior derecha, toca Enfoque y luego No molestar. En Android, desliza hacia abajo desde la parte superior y toca No interrumpir (en algunos teléfonos dice No molestar). Silencia la mayoría de las llamadas y notificaciones, lo que puede ayudar a que nada interrumpa el temporizador ni el marcador. Vale la pena hacer una prueba rápida en tu teléfono antes de un evento importante. Desactívalo cuando termines.',
  'es-ES':
    'Prueba a activar No molestar antes de la clase o de un torneo. En iPhone, desliza hacia abajo desde la esquina superior derecha, toca Modos y luego No molestar. En Android, desliza hacia abajo desde la parte superior y toca No molestar. Silencia la mayoría de las llamadas y notificaciones, lo que puede ayudar a que nada interrumpa el temporizador ni el marcador. Merece la pena hacer una prueba rápida en tu móvil antes de un evento importante. Desactívalo cuando acabes.',
  ja: 'クラスや大会の前に、おやすみモードをオンにしてみてください。iPhoneでは、画面の右上隅から下にスワイプし、「集中モード」をタップしてから「おやすみモード」をタップします。Androidでは、画面の上から下にスワイプし、「サイレント モード」をタップします（一部の機種では「通知をミュート」）。ほとんどの電話や通知が鳴らなくなるので、タイマーやスコアボードが邪魔されにくくなります。大事なイベントの前に、お使いのスマートフォンで一度試しておくと安心です。終わったらオフに戻してください。',
};

/** Public and iOS copy is White-only, and it must not promise that sound comes back after a call. */
export const DND_BANNED =
  /edition|\balpha\b|stripe|\bdrive\b|gracie|barra|coach|student|instructor|browser|navegador|ブラウザ|resume|resumes|retoma|reanuda|再開|vuelve el sonido|volta o som/i;

/** Locale lookup with the app's fallback: es-ES, then es-419, then English. */
export function resolveDnd(bags: Partial<Record<DndLanguage, Record<string, unknown>>>, lang: DndLanguage, key: string): string | undefined {
  const chain: DndLanguage[] = lang === 'es-ES' ? ['es-ES', 'es-419', 'en'] : lang === 'en' ? ['en'] : [lang, 'en'];
  for (const step of chain) {
    const value = bags[step]?.[key];
    if (typeof value === 'string' && value) return value;
  }
  return undefined;
}

/** Menu names checked against Apple's and Google's localized help pages. */
export const DND_IPHONE_MENU_NAMES: Record<DndLanguage, readonly string[]> = {
  en: ['Focus', 'Do Not Disturb'],
  'pt-BR': ['Foco', 'Não Perturbe'],
  'es-419': ['Enfoque', 'No molestar'],
  'es-ES': ['Modos', 'No molestar'],
  ja: ['「集中モード」', '「おやすみモード」'],
};

export const DND_ANDROID_MENU_NAMES: Record<DndLanguage, readonly string[]> = {
  en: ['Do Not Disturb'],
  'pt-BR': ['Não perturbe'],
  'es-419': ['No interrumpir', 'No molestar'],
  'es-ES': ['No molestar'],
  ja: ['「サイレント モード」', '「通知をミュート」'],
};

export const DND_WRONG_MENU_NAMES = /Concentración|Concentracion|Central de Controle|Centro de control|コントロールセンター/;

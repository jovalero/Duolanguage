import type { Metadata, Viewport } from 'next';
import { GlobalStudyRuntime } from '@/components/GlobalStudyRuntime';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'Duolanguage — Inglés MCER A1 a C1',
    template: '%s · Duolanguage',
  },
  description:
    'Aprende inglés paso a paso desde A1 hasta C1 con lecciones interactivas, pronunciación y práctica diaria.',
  applicationName: 'Duolanguage',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Duolanguage',
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [
      { url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  viewportFit: 'cover',
  themeColor: '#059669',
};

const PREFS_BOOTSTRAP_SCRIPT = `
try {
  var raw = localStorage.getItem('duolanguage:prefs:v1');
  if (raw) {
    var p = JSON.parse(raw);
    if (p && p.reduceMotion) document.documentElement.dataset.reduceMotion = 'true';
    if (p && (p.textSize === 'large' || p.textSize === 'xlarge')) {
      document.documentElement.dataset.textSize = p.textSize;
    }
    if (p && p.theme === 'dark') {
      document.documentElement.classList.add('dark');
      document.documentElement.dataset.theme = 'dark';
      document.documentElement.style.colorScheme = 'dark';
    }
  }
} catch (_) {}
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" suppressHydrationWarning>
      <body className="min-h-dvh bg-slate-50 font-sans text-slate-900 antialiased selection:bg-emerald-100 selection:text-emerald-900 dark:bg-slate-950 dark:text-slate-100 dark:selection:bg-emerald-900 dark:selection:text-emerald-100">
        <script dangerouslySetInnerHTML={{ __html: PREFS_BOOTSTRAP_SCRIPT }} />
        {children}
        <GlobalStudyRuntime />
      </body>
    </html>
  );
}

import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '@fontsource-variable/literata/wght.css';
import '@fontsource-variable/literata/wght-italic.css';
import '@fontsource/tiro-devanagari-hindi/400.css';
import '@fontsource/tiro-tamil/400.css';
import '@fontsource/tiro-telugu/400.css';
import '@fontsource/noto-serif-gujarati/400.css';
import { AccessForm } from '@/components/AccessForm';
import './globals.css';

export const metadata: Metadata = {
  title: 'Book Reading with Agents',
  description: 'Read or listen to a book in your language, and talk about it without spoilers.',
  appleWebApp: { capable: true, statusBarStyle: 'default', title: 'Book' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#fcfcfa' },
    { media: '(prefers-color-scheme: dark)', color: '#15181d' },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <AccessForm />
      </body>
    </html>
  );
}

import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { PhoneFrame } from '@/components/layout/PhoneFrame';
import { VoiceProvider } from '@/providers/VoiceProvider';
import '@/styles/globals.css';

export const metadata: Metadata = {
  title: 'Gdańsk na dziś',
  description: 'Asystentka, która pomaga znaleźć coś ciekawego do zrobienia w Gdańsku.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pl">
      <body>
        <VoiceProvider>
          <PhoneFrame>{children}</PhoneFrame>
        </VoiceProvider>
      </body>
    </html>
  );
}

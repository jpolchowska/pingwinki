import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { PhoneFrame } from '@/components/layout/PhoneFrame';
import { AssistantProvider } from '@/providers/AssistantProvider';
import { ConversationProvider } from '@/providers/ConversationProvider';
import { MyPlanProvider } from '@/providers/MyPlanProvider';
import { NavigationProvider } from '@/providers/NavigationProvider';
import { PreferencesProvider } from '@/providers/PreferencesProvider';
import '@/styles/globals.css';

export const metadata: Metadata = {
  title: 'Gdańsk z Kokosanką',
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
        <AssistantProvider>
          <PreferencesProvider>
            <ConversationProvider>
              <MyPlanProvider>
                <NavigationProvider>
                  <PhoneFrame>{children}</PhoneFrame>
                </NavigationProvider>
              </MyPlanProvider>
            </ConversationProvider>
          </PreferencesProvider>
        </AssistantProvider>
      </body>
    </html>
  );
}

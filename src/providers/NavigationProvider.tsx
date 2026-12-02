'use client';

import { usePathname, useRouter } from 'next/navigation';
import { createContext, use, useCallback, useEffect, useRef, type ReactNode } from 'react';

const NavigationContext = createContext<((fallbackHref: string) => void) | null>(null);

// Knows whether the user came from another screen of the app, so "Wróć" never leaves the app.
export function NavigationProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const visitedRef = useRef(0);
  const firstRenderRef = useRef(true);

  useEffect(() => {
    visitedRef.current += 1;
    if (firstRenderRef.current) {
      firstRenderRef.current = false;
      return;
    }
    // After a screen change, move focus to its heading, as screen readers expect.
    document.querySelector<HTMLElement>('main h1, header h1')?.focus({ preventScroll: true });
  }, [pathname]);

  const goBack = useCallback(
    (fallbackHref: string) => {
      if (visitedRef.current > 1) router.back();
      else router.push(fallbackHref);
    },
    [router],
  );

  return <NavigationContext value={goBack}>{children}</NavigationContext>;
}

export function useGoBack(): (fallbackHref: string) => void {
  const goBack = use(NavigationContext);
  if (!goBack) throw new Error('useGoBack must be used inside NavigationProvider');
  return goBack;
}

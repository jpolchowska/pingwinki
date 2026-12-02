import { forwardRef, type ReactNode } from 'react';
import styles from './ScreenBody.module.css';

interface ScreenBodyProps {
  children: ReactNode;
  variant?: 'default' | 'details' | 'voice';
}

/** The scrollable main area of a screen, between the header and the bottom bar. */
export const ScreenBody = forwardRef<HTMLElement, ScreenBodyProps>(function ScreenBody(
  { children, variant = 'default' },
  ref,
) {
  return (
    <main ref={ref} className={`${styles.body} ${variant === 'default' ? '' : styles[variant]}`}>
      {children}
    </main>
  );
});

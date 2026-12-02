import Link from 'next/link';
import { AppHeader } from '@/components/layout/AppHeader';
import { ScreenBody } from '@/components/layout/ScreenBody';
import buttons from '@/components/ui/buttons.module.css';
import styles from './RecordDetails.module.css';

export function RecordNotFound({ backHref }: { backHref: string }) {
  return (
    <>
      <AppHeader backHref={backHref} />
      <ScreenBody variant="details">
        <h1 className={styles.title} tabIndex={-1}>
          Nie znaleziono
        </h1>
        <p>Tej pozycji nie ma już w bazie albo link jest niepoprawny.</p>
        <Link className={`${buttons.textLink} ${buttons.alignStart}`} href={backHref}>
          Wróć do listy
        </Link>
      </ScreenBody>
    </>
  );
}

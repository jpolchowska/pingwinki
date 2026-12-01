import styles from './AppHeader.module.css';

export function AppHeader({ title }: { title: string }) {
  return (
    <header className={styles.header}>
      <h1>{title}</h1>
    </header>
  );
}

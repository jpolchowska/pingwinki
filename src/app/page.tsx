import { redirect } from 'next/navigation';

// The chat screen will replace this redirect.
export default function HomePage() {
  redirect('/voice');
}

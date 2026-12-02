import { RecordDetails } from '@/components/records/RecordDetails';
import { decodeRouteParam } from '@/lib/routes';

export default async function EventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <RecordDetails id={decodeRouteParam(id)} backHref="/events" />;
}

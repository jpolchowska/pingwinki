import { RecordLocation } from '@/components/records/RecordLocation';
import { decodeRouteParam } from '@/lib/routes';

export default async function EventLocationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <RecordLocation id={decodeRouteParam(id)} backHref="/events" />;
}

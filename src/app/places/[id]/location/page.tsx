import { RecordLocation } from '@/components/records/RecordLocation';
import { decodeRouteParam } from '@/lib/routes';

export default async function PlaceLocationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <RecordLocation id={decodeRouteParam(id)} backHref="/places" />;
}

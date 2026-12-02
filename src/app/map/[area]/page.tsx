import { redirect } from 'next/navigation';
import { MapScreen } from '@/components/map/MapScreen';
import { isAreaId } from '@/lib/map';

export default async function AreaMapPage({ params }: { params: Promise<{ area: string }> }) {
  const { area } = await params;
  if (!isAreaId(area)) redirect('/map');
  return <MapScreen area={area} />;
}

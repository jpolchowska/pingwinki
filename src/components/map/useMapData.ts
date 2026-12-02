'use client';

import { useEffect, useState } from 'react';
import { loadMapData, type MapData } from '@/lib/map';

/** The map data, or null while it is loading. */
export function useMapData(): MapData | null {
  const [map, setMap] = useState<MapData | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadMapData().then((data) => {
      if (!cancelled) setMap(data);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return map;
}

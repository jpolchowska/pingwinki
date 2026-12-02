'use client';

import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import { GDANSK_CENTER, type PlaceGroup } from '@/lib/map';
import styles from './PlacesMap.module.css';

interface PlacesMapProps {
  groups: PlaceGroup[];
  /** Turns a group into the marker's link: the place's events or a record page. */
  linksFor: (group: PlaceGroup) => { href: string; label: string }[];
  label: string;
  height?: number;
}

const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

/**
 * OpenStreetMap with one marker per place. The list next to the map shows the same places,
 * so everything is also available without the map (keyboard, screen reader).
 */
export function PlacesMap({ groups, linksFor, label, height = 300 }: PlacesMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const key = groups.map((group) => `${group.key}:${group.records.length}`).join('|');

  useEffect(() => {
    let map: import('leaflet').Map | undefined;
    let cancelled = false;

    // Leaflet needs the browser, so it is loaded only here.
    void import('leaflet').then((L) => {
      if (cancelled || !containerRef.current) return;
      map = L.map(containerRef.current, { scrollWheelZoom: false });
      L.tileLayer(TILES, { maxZoom: 19, attribution: ATTRIBUTION }).addTo(map);

      const markers = groups.map((group) => {
        const marker = L.circleMarker([group.point.lat, group.point.lon], {
          radius: group.records.length > 1 ? 11 : 8,
          color: '#ffffff',
          weight: 2,
          fillColor: '#103f5e',
          fillOpacity: 1,
        });
        const links = linksFor(group)
          .map((link) => `<a href="${escapeHtml(link.href)}">${escapeHtml(link.label)}</a>`)
          .join('<br>');
        marker.bindPopup(`<strong>${escapeHtml(group.name)}</strong><br>${links}`);
        return marker;
      });

      if (markers.length > 0) {
        const layer = L.featureGroup(markers).addTo(map);
        map.fitBounds(layer.getBounds(), { padding: [28, 28], maxZoom: 16 });
      } else {
        map.setView([GDANSK_CENTER.lat, GDANSK_CENTER.lon], 12);
      }
    });

    return () => {
      cancelled = true;
      map?.remove();
    };
    // Rebuild only when the places change, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return <div ref={containerRef} className={styles.map} style={{ height }} role="region" aria-label={label} />;
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

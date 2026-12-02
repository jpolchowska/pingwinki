'use client';

import 'leaflet/dist/leaflet.css';
import { useEffect, useRef, useState } from 'react';
import { GDANSK_CENTER, type PlaceGroup, type Point } from '@/lib/map';
import { FacilitiesLayer } from './FacilitiesLayer';
import styles from './PlacesMap.module.css';

export interface MapLink {
  href: string;
  label: string;
  /** Opens in a new tab, e.g. a place's OpenStreetMap page. */
  external?: boolean;
}

interface PlacesMapProps {
  groups: PlaceGroup[];
  /** Turns a group into the marker's links: the place's events, a record page or an OpenStreetMap page. */
  linksFor: (group: PlaceGroup) => MapLink[];
  label: string;
  height?: number;
  /** The agent's start point, marked "Start". */
  origin?: Point | null;
  /** A day plan: markers show their number and a dashed line joins them in plan order. */
  numbered?: boolean;
  /** Toilets and benches from OpenStreetMap around the first place. */
  facilities?: boolean;
}

const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const NAVY = '#103f5e';
const AMBER = '#e09a2b';

/**
 * OpenStreetMap with one marker per place. The list next to the map shows the same places,
 * so everything is also available without the map (keyboard, screen reader).
 */
export function PlacesMap({ groups, linksFor, label, height = 300, origin, numbered, facilities }: PlacesMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<import('leaflet').Map | null>(null);
  const key = [
    groups.map((group) => `${group.key}:${group.records.length}`).join('|'),
    origin ? `${origin.lat},${origin.lon}` : '',
    numbered ? 'plan' : '',
  ].join('/');

  useEffect(() => {
    let created: import('leaflet').Map | undefined;
    let cancelled = false;

    // Leaflet needs the browser, so it is loaded only here.
    void import('leaflet').then((L) => {
      if (cancelled || !containerRef.current) return;
      created = L.map(containerRef.current, { scrollWheelZoom: false });
      L.tileLayer(TILES, { maxZoom: 19, attribution: ATTRIBUTION }).addTo(created);

      const positions: [number, number][] = [];
      const layers: import('leaflet').Layer[] = [];

      if (origin) {
        positions.push([origin.lat, origin.lon]);
        layers.push(
          L.marker([origin.lat, origin.lon], {
            icon: L.divIcon({ className: styles.start, html: '<span>Start</span>', iconSize: [56, 26] }),
            keyboard: false,
          }),
        );
      }

      groups.forEach((group, index) => {
        const position: [number, number] = [group.point.lat, group.point.lon];
        positions.push(position);
        const marker = numbered
          ? L.marker(position, {
              icon: L.divIcon({ className: styles.number, html: `<span>${index + 1}</span>`, iconSize: [30, 30] }),
            })
          : L.circleMarker(position, {
              radius: group.records.length > 1 ? 11 : 8,
              color: '#ffffff',
              weight: 2,
              fillColor: NAVY,
              fillOpacity: 1,
            });
        const links = linksFor(group)
          .map((link) =>
            link.external
              ? `<a href="${escapeHtml(link.href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(link.label)}</a>`
              : `<a href="${escapeHtml(link.href)}">${escapeHtml(link.label)}</a>`,
          )
          .join('<br>');
        marker.bindPopup(`<strong>${numbered ? `${index + 1}. ` : ''}${escapeHtml(group.name)}</strong><br>${links}`);
        layers.push(marker);
      });

      if (numbered && positions.length > 1) {
        layers.push(L.polyline(positions, { color: AMBER, weight: 4, dashArray: '8 8', interactive: false }));
      }

      L.featureGroup(layers).addTo(created);
      if (positions.length === 1) created.setView(positions[0]!, facilities ? 17 : 15);
      else if (positions.length > 1) created.fitBounds(positions, { padding: [28, 28], maxZoom: 16 });
      else created.setView([GDANSK_CENTER.lat, GDANSK_CENTER.lon], 12);
      setMap(created);
    });

    return () => {
      cancelled = true;
      setMap(null);
      created?.remove();
    };
    // Rebuild only when the places change, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const center = groups[0]?.point;

  return (
    <>
      <div ref={containerRef} className={styles.map} style={{ height }} role="region" aria-label={label} />
      {numbered && (
        <p className={styles.note}>
          Numery to kolejność planu{origin ? ', „Start” to punkt startu' : ''}. Linia pokazuje kolejność, nie trasę
          przejazdu.
        </p>
      )}
      {facilities && map && center && <FacilitiesLayer map={map} center={center} />}
    </>
  );
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

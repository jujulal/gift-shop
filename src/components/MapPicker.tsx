"use client";

import { useEffect, useRef } from "react";
import type { Map as LeafletMap, Marker } from "leaflet";
import "leaflet/dist/leaflet.css";
import { CITY_CENTERS, inNepal } from "@/lib/geo";

type Pin = { lat: number; lng: number } | null;

/**
 * Browse an OpenStreetMap map and tap to drop (or drag) the delivery pin.
 * Leaflet is loaded only in the browser.
 */
export function MapPicker({ city, pin, onPin }: { city: string; pin: Pin; onPin: (p: { lat: number; lng: number }) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const marker = useRef<Marker | null>(null);
  const onPinRef = useRef(onPin);
  useEffect(() => {
    onPinRef.current = onPin;
  }, [onPin]);

  // create the map once
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !el.current || map.current) return;
      const center = pin ?? (CITY_CENTERS[city] ? { lat: CITY_CENTERS[city][0], lng: CITY_CENTERS[city][1] } : { lat: 27.7172, lng: 85.324 });
      const m = L.map(el.current, { center: [center.lat, center.lng], zoom: pin ? 17 : 14, maxBounds: [[25.5, 79.5], [31.5, 89.5]] });
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(m);
      const icon = L.divIcon({ className: "", html: '<div style="font-size:32px;line-height:32px">📍</div>', iconSize: [32, 32], iconAnchor: [16, 32] });
      const place = (lat: number, lng: number) => {
        if (!inNepal(lat, lng)) return;
        if (!marker.current) {
          marker.current = L.marker([lat, lng], { draggable: true, icon, keyboard: true, title: "Delivery pin" }).addTo(m);
          marker.current.on("dragend", () => {
            const p = marker.current!.getLatLng();
            onPinRef.current({ lat: round(p.lat), lng: round(p.lng) });
          });
        } else marker.current.setLatLng([lat, lng]);
        onPinRef.current({ lat: round(lat), lng: round(lng) });
      };
      m.on("click", (e) => place(e.latlng.lat, e.latlng.lng));
      if (pin) place(pin.lat, pin.lng);
      map.current = m;
      // expose for tests and for the "use my location" button
      (el.current as HTMLDivElement & { __place?: typeof place }).__place = place;
    })();
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
      marker.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // follow pins typed or pasted elsewhere in the form
  useEffect(() => {
    if (!pin || !map.current) return;
    const current = marker.current?.getLatLng();
    if (current && round(current.lat) === pin.lat && round(current.lng) === pin.lng) return;
    (el.current as (HTMLDivElement & { __place?: (a: number, b: number) => void }) | null)?.__place?.(pin.lat, pin.lng);
    map.current.setView([pin.lat, pin.lng], Math.max(map.current.getZoom(), 16));
  }, [pin]);

  return (
    <div>
      <div
        ref={el}
        data-testid="map-picker"
        role="application"
        aria-label={`Map of ${city}. Tap to drop the delivery pin, drag it to adjust.`}
        className="relative z-0 h-72 w-full overflow-hidden rounded-lg border border-stone-300 sm:h-80"
      />
      <p className="mt-1 text-xs text-stone-500">Zoom in and tap the recipient&apos;s house to drop a pin. Drag the pin to adjust it.</p>
    </div>
  );
}

const round = (n: number) => Math.round(n * 1e6) / 1e6;

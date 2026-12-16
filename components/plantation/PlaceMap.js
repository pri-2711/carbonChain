"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";

// A small OpenStreetMap map (Leaflet). Pins are plain styled circles, so no image files are needed.
// Props: center {lat,lng}, places [{id,lat,lng,name}], activeId, onSelect(id). Pins exist only for places passed in.
export default function PlaceMap({ center, places, activeId, onSelect, label, onTileError, className = "h-72 sm:h-80" }) {
  const box = useRef(null);
  const state = useRef({});

  useEffect(() => {
    let cancelled = false;
    import("leaflet").then(({ default: L }) => {
      if (cancelled || !box.current) return;
      const map = L.map(box.current, { scrollWheelZoom: false }).setView([center.lat, center.lng], 11);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).on("tileerror", () => onTileError?.()).addTo(map);
      const icon = (active) => L.divIcon({ className: "", iconSize: [26, 26], iconAnchor: [13, 13],
        html: `<span style="display:block;width:26px;height:26px;border-radius:50%;border:3px solid #fff;box-shadow:0 1px 5px #0006;background:${active ? "#E0A100" : "#1F6B45"}"></span>` });
      const pins = new Map(places.map((p) => {
        const marker = L.marker([p.lat, p.lng], { icon: icon(false), title: p.name, keyboard: true }).addTo(map);
        marker.on("click", () => onSelect(p.id));
        return [p.id, marker];
      }));
      L.circleMarker([center.lat, center.lng], { radius: 6, color: "#10291F", weight: 2, fillOpacity: 0.9 }).addTo(map);
      if (places.length) map.fitBounds(L.latLngBounds([[center.lat, center.lng], ...places.map((p) => [p.lat, p.lng])]).pad(0.15), { maxZoom: 13 });
      state.current = { L, map, pins, icon };
    });
    return () => { cancelled = true; state.current.map?.remove(); state.current = {}; };
  }, [center, places]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep the map correct when its box changes size (layout change, window resize).
  useEffect(() => {
    if (!box.current || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => state.current.map?.invalidateSize());
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const { pins, icon, map } = state.current;
    if (!pins) return;
    pins.forEach((marker, id) => marker.setIcon(icon(id === activeId)).setZIndexOffset(id === activeId ? 1000 : 0));
    const active = pins.get(activeId);
    if (active) map.panTo(active.getLatLng());
  }, [activeId]);

  return <div ref={box} role="application" aria-label={label} data-map className={`z-0 w-full overflow-hidden rounded-3xl border border-[#D5E2D8] ${className}`} />;
}

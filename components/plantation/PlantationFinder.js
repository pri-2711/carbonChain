"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/components/i18n/LanguageProvider";
import { CARD, INPUT, OUTLINE, Notice, PageShell, SOLID } from "@/components/assess/ui";
import nationalData from "@/data/plantation-organisations.json";
import { DISTRICTS } from "@/lib/location";
import { saveProfile, useProfile } from "@/lib/profile";
import PlaceMap from "./PlaceMap";

const RESULTS_KEY = "carbon-chain-results";

function PlaceCard({ place, active, onSelect, t }) {
  return (
    <article id={`place-${place.id}`} data-place={place.id} aria-current={active} onClick={() => onSelect(place.id)}
      className={`${CARD} flex cursor-pointer flex-col gap-2 border-2 p-4 text-sm break-words transition ${active ? "border-[#E0A100] bg-[#FFFBEA]" : "border-transparent"}`}>
      <div className="flex items-start justify-between gap-3">
        <h3 lang="en" className="font-heading text-base font-bold text-forest">{place.name}</h3>
        <span className="flex-none rounded-full bg-[#EAF3E3] px-2.5 py-0.5 text-xs font-semibold text-forest tabular-nums">{place.distanceKm} km</span>
      </div>
      <span lang="en" className="text-xs font-semibold text-primary">{place.category}</span>
      {place.address && <p lang="en" className="text-muted">{place.address}</p>}
      {place.rating !== undefined && place.rating !== null && <p className="text-xs text-muted tabular-nums">★ {place.rating}{place.ratings ? ` (${place.ratings})` : ""}</p>}
      {place.phone && <a lang="en" href={`tel:${place.phone.replace(/[^+\d]/g, "")}`} className="font-semibold text-primary underline">{place.phone}</a>}
      <div className="mt-1 flex flex-wrap gap-2">
        <a href={place.mapsUrl ?? place.website ?? place.directions} target="_blank" rel="noopener noreferrer" className={`${OUTLINE} min-h-10 px-4 text-sm`}>{t("View Details")}</a>
        <a href={place.directions} target="_blank" rel="noopener noreferrer" className={`${SOLID} min-h-10 px-4 text-sm`}>{t("Get Directions")}</a>
      </div>
    </article>
  );
}

export default function PlantationFinder() {
  const t = useT();
  const { profile, ready } = useProfile();
  const [state, setState] = useState({ status: "idle" });
  const [activeId, setActive] = useState(null);
  const [form, setForm] = useState({ city: "", district: "" });
  const list = useRef(null);

  // Back goes to the saved result in this tab, so nothing is calculated again.
  const [hasResults, setHasResults] = useState(false);
  useEffect(() => setHasResults(Boolean(sessionStorage.getItem(RESULTS_KEY))), []);

  const search = (city, district) => {
    setState({ status: "loading" });
    fetch(`/api/places?${new URLSearchParams({ city, district })}`)
      .then(async (r) => (r.ok ? r.json() : Promise.reject((await r.json().catch(() => ({}))).error)))
      .then((data) => setState({ status: "done", data }))
      .catch((error) => setState({ status: error === "not_found" ? "not_found" : "failed" }));
  };

  useEffect(() => {
    if (ready && profile.city && profile.district) search(profile.city, profile.district);
    else if (ready) setState({ status: "ask" });
  }, [ready, profile.city, profile.district]);

  const select = (id) => {
    setActive(id);
    document.getElementById(`place-${id}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };

  const places = state.data?.places ?? [];
  const back = hasResults
    ? <Link href="/calculator?results=1" data-back-results className={`${OUTLINE} min-h-11 px-5 text-sm`}>{t("Back to Results")}</Link>
    : <Link href="/home" className={`${OUTLINE} min-h-11 px-5 text-sm`}>{t("Back to Home")}</Link>;

  return (
    <PageShell title={t("Find Plantation Organisations & Nurseries Near You")} action={back}>
      {state.status === "ask" && (
        <form className={`${CARD} flex flex-col gap-4`} onSubmit={(e) => { e.preventDefault(); saveProfile({ ...profile, ...form }); window.location.reload(); }}>
          <p className="text-sm text-muted">{t("Enter your city and district to find places near you.")}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <input aria-label={t("City, town or village")} placeholder={t("City, town or village")} value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} required maxLength={60} className={INPUT} />
            <select aria-label={t("District")} value={form.district} onChange={(e) => setForm({ ...form, district: e.target.value })} required className={INPUT}>
              <option value="">{t("Choose district")}</option>
              {DISTRICTS.map((d) => <option key={d} value={d} lang="en">{d}</option>)}
            </select>
          </div>
          <button type="submit" className={`${SOLID} self-start`}>{t("Search")}</button>
        </form>
      )}

      {profile.city && <p className="text-sm font-semibold text-forest" lang="en">{profile.city}, {profile.district}</p>}
      {state.status === "loading" && <p role="status" className="text-muted">{t("Searching near you…")}</p>}
      {state.status === "not_found" && <Notice>{t("We could not find that place in Gujarat. Check the city name and district.")}</Notice>}
      {state.status === "failed" && <Notice>{t("The map service is not responding. Please try again in a few minutes.")}</Notice>}

      {state.status === "done" && (
        <>
          <PlaceMap center={state.data.center} places={places} activeId={activeId} onSelect={select} label={t("Map of places near you")} />
          {places.length === 0 ? (
            <Notice tone="info">{t("No nurseries or plantation organisations were found within {km} km on the map data. The national organisations below may still help.", { km: state.data.radiusKm })}</Notice>
          ) : (
            <div ref={list} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {places.map((p) => <PlaceCard key={p.id} place={p} active={p.id === activeId} onSelect={setActive} t={t} />)}
            </div>
          )}
          <p className="text-xs text-muted">{t(state.data.provider === "google" ? "Places from Google Maps. Confirm details before you visit." : "Places from OpenStreetMap contributors. Details may be incomplete. Confirm before you visit.")}</p>
        </>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="font-heading text-xl font-bold text-forest">{t("National organisations")}</h2>
        <p className="text-sm text-muted">{t("These organisations plant across India. They are not a verified local presence near you.")}</p>
        <div className="grid gap-4 lg:grid-cols-3">
          {nationalData.organisations.map((o) => (
            <article key={o.id} className={`${CARD} flex flex-col gap-2 text-sm break-words`}>
              <h3 lang="en" className="font-heading text-base font-bold text-forest">{o.name}</h3>
              <span className="self-start rounded-full bg-[#EAF3E3] px-3 py-1 text-xs font-semibold text-forest">{t(o.coversGujarat ? "Works in Gujarat" : "Gujarat coverage not stated on its website")}</span>
              <p lang="en" className="text-muted">{o.activities}</p>
              {o.phones[0] && <a lang="en" href={`tel:${o.phones[0].replace(/[^+\d]/g, "")}`} className="font-semibold text-primary underline">{o.phones[0]}</a>}
              <a href={o.website} target="_blank" rel="noopener noreferrer" className="mt-auto font-semibold text-primary underline">{t("Visit website")}</a>
            </article>
          ))}
        </div>
      </section>
    </PageShell>
  );
}

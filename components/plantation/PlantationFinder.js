"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/components/i18n/LanguageProvider";
import { CARD, INPUT, OUTLINE, Notice, PageShell, SOLID } from "@/components/assess/ui";
import nationalData from "@/data/plantation-organisations.json";
import { isLocation } from "@/lib/geography";
import LocationFields from "@/components/assess/LocationFields";
import { saveProfile, useProfile } from "@/lib/profile";
import { readCommunity } from "@/lib/report-store";
import PlaceMap from "./PlaceMap";

const RESULTS_KEY = "carbon-chain-results";
// Opened from the village or city results: only places inside the chosen district are searched.
const fromCommunityPage = () => new URLSearchParams(window.location.search).get("from") === "community";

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
      {place.phone && <a lang="en" href={`tel:${place.phone.replace(/[^+\d]/g, "")}`} className="font-semibold text-primary underline">{place.phone}</a>}
      <div className="mt-1 flex flex-wrap gap-2">
        <a href={place.website ?? place.osmUrl} target="_blank" rel="noopener noreferrer" className={`${OUTLINE} min-h-10 px-4 text-sm`}>{t("View Details")}</a>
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
  const [tilesFailed, setTilesFailed] = useState(false);
  const [form, setForm] = useState({ state: "", district: "", city: "" });
  const list = useRef(null);

  // Back goes to the saved result in this tab, so nothing is calculated again.
  const [hasResults, setHasResults] = useState(false);
  // Arriving from the village or city results (?from=community): Back goes to those results instead.
  const [fromCommunity, setFromCommunity] = useState(false);
  useEffect(() => {
    setHasResults(Boolean(sessionStorage.getItem(RESULTS_KEY)));
    setFromCommunity(new URLSearchParams(window.location.search).get("from") === "community" && Boolean(readCommunity()?.data));
  }, []);

  const search = (city, district, state) => {
    setState({ status: "loading" });
    fetch(`/api/places?${new URLSearchParams({ city, district, state, ...(fromCommunityPage() && { scope: "district" }) })}`)
      .then(async (r) => (r.ok ? r.json() : Promise.reject((await r.json().catch(() => ({}))).error)))
      .then((data) => setState({ status: "done", data }))
      .catch((error) => setState({ status: error === "not_found" ? "not_found" : "failed" }));
  };

  useEffect(() => {
    if (ready && profile.city && profile.district) search(profile.city, profile.district, profile.state);
    else if (ready) setState({ status: "ask" });
  }, [ready, profile.city, profile.district]);

  const select = (id) => {
    setActive(id);
    document.getElementById(`place-${id}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };

  const places = state.data?.places ?? [];
  const back = fromCommunity
    ? <Link href="/assess/community?results=1" data-back-results className={`${OUTLINE} min-h-11 px-5 text-sm`}>{t("Back to Results")}</Link>
    : hasResults
    ? <Link href="/calculator?results=1" data-back-results className={`${OUTLINE} min-h-11 px-5 text-sm`}>{t("Back to Results")}</Link>
    : <Link href="/home" className={`${OUTLINE} min-h-11 px-5 text-sm`}>{t("Back to Home")}</Link>;

  return (
    <PageShell title={t("Find Plantation Organisations & Nurseries Near You")} action={back} width="max-w-[1400px]">
      {state.status === "ask" && (
        <form className={`${CARD} flex flex-col gap-4`} onSubmit={(e) => { e.preventDefault(); saveProfile({ ...profile, ...form }); window.location.reload(); }}>
          <p className="text-sm text-muted">{t("Enter your city and district to find places near you.")}</p>
          <LocationFields value={form} onChange={setForm} />
          <button type="submit" disabled={!isLocation(form) || !form.city.trim()} className={`${SOLID} self-start`}>{t("Search")}</button>
        </form>
      )}

      {profile.city && <p className="text-sm font-semibold text-forest" lang="en">{profile.city}, {profile.district}, {profile.state}</p>}
      {state.status === "loading" && <p role="status" className="text-muted">{t("Searching near you…")}</p>}
      {state.status === "not_found" && <Notice>{t("We could not find that place in the chosen state. Check the place name and district.")}</Notice>}
      {state.status === "failed" && (
        <Notice>
          <span className="flex flex-wrap items-center justify-between gap-3">
            <span>{t("The map service is not responding. Please try again in a few minutes.")}</span>
            <button type="button" data-retry onClick={() => search(profile.city, profile.district, profile.state)} className={`${OUTLINE} min-h-10 px-4 text-sm`}>{t("Retry")}</button>
          </span>
        </Notice>
      )}

      {state.status === "done" && tilesFailed && <p role="status" data-tiles-failed className="text-xs text-muted">{t("The map background could not be loaded. The places below are still listed.")}</p>}

      {(state.status === "done" || state.status === "failed" || state.status === "not_found") && (
        <div data-layout className={`grid gap-6 ${state.status === "done" ? "lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start" : ""}`}>
          <div ref={list} data-list className="flex min-w-0 flex-col gap-4 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto lg:pr-2">
            {state.status === "done" && (places.length === 0 ? (
              <Notice tone="info"><span data-empty>{state.data.scope === "district" && state.data.radiusKm === null
                ? t("No mapped nurseries or plantation organisations were found in {district} district. OpenStreetMap does not map every nursery, so this does not mean there are none. The national organisations below may still help.", { district: state.data.district })
                : t("No mapped nurseries or plantation organisations were found within {km} km. OpenStreetMap does not map every nursery, so this does not mean there are none. The national organisations below may still help.", { km: state.data.radiusKm })}</span></Notice>
            ) : (
              <>
                <h2 className="font-heading text-xl font-bold text-forest">{t("Nurseries and organisations near you")}</h2>
                {places.map((p) => <PlaceCard key={p.id} place={p} active={p.id === activeId} onSelect={setActive} t={t} />)}
                <p className="text-xs text-muted">{t("Places from OpenStreetMap contributors. Details may be incomplete. Confirm before you visit.")}</p>
              </>
            ))}

            <section data-national className="flex flex-col gap-3">
              <h2 className="font-heading text-xl font-bold text-forest">{t("National organisations")}</h2>
              <p className="text-sm text-muted">{t("These organisations plant across India. They are not a verified local presence near you.")}</p>
              {nationalData.organisations.map((o) => (
                <article key={o.id} className={`${CARD} flex flex-col gap-2 p-4 text-sm break-words`}>
                  <h3 lang="en" className="font-heading text-base font-bold text-forest">{o.name}</h3>
                  <span className="self-start rounded-full bg-[#EAF3E3] px-3 py-1 text-xs font-semibold text-forest">{t(o.coversGujarat ? "Works in Gujarat" : "Gujarat coverage not stated on its website")}</span>
                  <p lang="en" className="text-muted">{o.activities}</p>
                  {o.phones[0] && <a lang="en" href={`tel:${o.phones[0].replace(/[^+\d]/g, "")}`} className="font-semibold text-primary underline">{o.phones[0]}</a>}
                  <a href={o.website} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline">{t("Visit website")}</a>
                </article>
              ))}
            </section>
          </div>

          {state.status === "done" && (
            <div className="min-w-0 lg:sticky lg:top-4">
              <PlaceMap center={state.data.center} places={places} activeId={activeId} onSelect={select} label={t("Map of places near you")} onTileError={() => setTilesFailed(true)}
                className="h-[26rem] sm:h-[30rem] lg:h-[calc(100dvh-7rem)] lg:min-h-[28rem]" />
            </div>
          )}
        </div>
      )}
    </PageShell>
  );
}

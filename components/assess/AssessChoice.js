"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useT } from "@/components/i18n/LanguageProvider";
import Icon from "@/components/Icon";
import { canonicalDistrict, isLocation, ruleSettlement } from "@/lib/geography";
import { saveProfile } from "@/lib/profile";
import LocationFields from "./LocationFields";
import { CARD, INPUT, PageShell, SOLID } from "./ui";

export default function AssessChoice() {
  const t = useT();
  const router = useRouter();
  const [form, setForm] = useState({ name: "", state: "", district: "", city: "" });
  const [busy, setBusy] = useState(false);
  const ready = isLocation(form) && form.city.trim() && !busy;

  // The place is classified (city or village) on the server; if that is slow or fails, the offline rule is used.
  async function startHousehold(event) {
    event.preventDefault();
    if (!ready) return;
    setBusy(true);
    let settlement = ruleSettlement(form);
    try {
      const response = await fetch(`/api/location?${new URLSearchParams({ state: form.state, district: form.district, city: form.city })}`, { signal: AbortSignal.timeout(10_000) });
      if (response.ok) settlement = await response.json();
    } catch { /* keep the offline rule */ }
    // A place that is the district's own name is saved under the official spelling ("baroda " becomes "Vadodara").
    saveProfile({ ...form, city: settlement.basis === "district" ? canonicalDistrict(form.state, form.district) : form.city, settlement });
    router.push("/calculator");
  }

  return (
    <PageShell title={t("Choose your assessment")} intro={t("Pick the option that fits. No account is needed for either one.")}>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className={`${CARD} flex flex-col gap-5 border-2 border-transparent p-6 sm:p-8`} aria-labelledby="household-title">
          <span className="flex size-14 items-center justify-center rounded-[18px] bg-[#EAF3E3]"><Icon name="home" /></span>
          <div className="flex flex-col gap-2">
            <h2 id="household-title" className="font-heading text-2xl font-extrabold text-forest">{t("Individual / Household Assessment")}</h2>
            <p className="leading-relaxed text-muted">{t("For one person or one household. Answer five short steps about electricity, cooking fuel, vehicles, solar and trees.")}</p>
          </div>
          <form onSubmit={startHousehold} className="mt-auto flex flex-col gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold">{t("Your name (optional)")}</span>
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={60} autoComplete="off" className={INPUT} />
            </label>
            <LocationFields value={form} onChange={(next) => setForm({ ...form, ...next })} />
            <button type="submit" disabled={!ready} className={SOLID}>{t("Start household assessment")} <span aria-hidden="true">→</span></button>
          </form>
        </section>

        <section className={`${CARD} flex flex-col gap-5 border-2 border-transparent bg-[#F3F8EF] p-6 sm:p-8`} aria-labelledby="community-title">
          <span className="flex size-14 items-center justify-center rounded-[18px] bg-[#DCEBD0]"><Icon name="leaf" /></span>
          <div className="flex flex-col gap-2">
            <h2 id="community-title" className="font-heading text-2xl font-extrabold text-forest">{t("Village / City Assessment")}</h2>
            <p className="leading-relaxed text-muted">{t("For a Sarpanch, village or city representative, or anyone assessing a community. Upload an Excel workbook of household data and get totals for the whole village or city.")}</p>
          </div>
          <div className="mt-auto flex flex-col gap-4">
            <Link href="/assess/community" className={SOLID}>{t("Start village or city assessment")} <span aria-hidden="true">→</span></Link>
          </div>
        </section>
      </div>
    </PageShell>
  );
}

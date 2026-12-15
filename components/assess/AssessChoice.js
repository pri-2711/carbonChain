"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useT } from "@/components/i18n/LanguageProvider";
import Icon from "@/components/Icon";
import { DISTRICTS } from "@/lib/location";
import { saveProfile } from "@/lib/profile";
import { CARD, INPUT, PageShell, SOLID } from "./ui";

export default function AssessChoice() {
  const t = useT();
  const router = useRouter();
  const [form, setForm] = useState({ name: "", city: "", district: "", area: "urban" });
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const ready = form.city.trim() && form.district;

  function startHousehold(event) {
    event.preventDefault();
    if (!ready) return;
    saveProfile(form);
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
              <input value={form.name} onChange={set("name")} maxLength={60} autoComplete="off" className={INPUT} />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-semibold">{t("City, town or village")}</span>
                <input value={form.city} onChange={set("city")} maxLength={60} required autoComplete="off" className={INPUT} data-city />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-semibold">{t("District")}</span>
                <select value={form.district} onChange={set("district")} required className={INPUT} data-district>
                  <option value="">{t("Choose district")}</option>
                  {DISTRICTS.map((d) => <option key={d} value={d} lang="en">{d}</option>)}
                </select>
              </label>
            </div>
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold">{t("Your home is in")}</span>
              <select value={form.area} onChange={set("area")} className={INPUT} data-area>
                <option value="urban">{t("A city or town")}</option>
                <option value="rural">{t("A village (Gram Panchayat)")}</option>
              </select>
            </label>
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

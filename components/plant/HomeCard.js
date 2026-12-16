"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { T, useT } from "@/components/i18n/LanguageProvider";
import { loadDrives } from "@/lib/drives";

// Home page card for the plantation-drive feature. The count comes from this device only.
export default function HomeCard() {
  const t = useT();
  const [count, setCount] = useState(0);
  useEffect(() => setCount(loadDrives().drives.length), []);
  return (
    <section data-plant-card className="mx-auto flex w-full max-w-[1160px] flex-col gap-4 rounded-3xl bg-surface p-7 shadow-soft sm:flex-row sm:items-center sm:justify-between">
      <div className="flex max-w-[640px] flex-col gap-2">
        <h2 className="font-heading text-[26px] font-extrabold text-forest"><T k="Plant trees with an organisation" /></h2>
        <p className="leading-relaxed text-muted"><T k="Discover organisations, participate in plantation drives, and keep track of the trees you plant." /></p>
      </div>
      <div className="flex flex-col items-start gap-2 sm:items-end">
        <Link href="/plant-trees" data-find-orgs className="inline-flex min-h-12 items-center justify-center rounded-full bg-forest px-7 text-[15px] font-semibold text-white transition hover:-translate-y-0.5 hover:shadow-lift">{t("Find organisations")}</Link>
        <Link href="/plant-trees?tab=drives" data-drive-count className="text-sm font-semibold text-primary">{t("{n} plantation drives planned", { n: count })}</Link>
      </div>
    </section>
  );
}

"use client";

import Link from "next/link";
import { useT } from "@/components/i18n/LanguageProvider";
import { CARD } from "@/components/assess/ui";
import { TAG_LABELS } from "@/lib/drives";

// Organisation facts are shown in English, as on the plantation page (names and addresses are not translated).
export default function OrgCard({ org, returnTo = null }) {
  const t = useT();
  return (
    <article data-org={org.id} className={`${CARD} flex flex-col gap-3 p-5 break-words`}>
      <div className="flex flex-col gap-1">
        <h3 lang="en" className="font-heading text-lg font-bold text-forest">{org.name}</h3>
        <span lang="en" className="text-xs font-semibold text-primary">{org.type}</span>
      </div>
      <dl className="flex flex-col gap-1.5 text-sm">
        <div><dt className="inline font-semibold text-text">{t("Area")}: </dt><dd lang="en" className="inline text-muted">{org.area}</dd></div>
        {org.location && <div><dt className="inline font-semibold text-text">{t("Location")}: </dt><dd lang="en" className="inline text-muted">{org.location}</dd></div>}
        <div><dt className="inline font-semibold text-text">{t("Main activity")}: </dt><dd lang="en" className="inline text-muted">{org.activity}</dd></div>
      </dl>
      <ul className="flex flex-wrap gap-2" aria-label={t("What it offers")}>
        {org.tags.map((tag) => <li key={tag} data-tag={tag} className="rounded-full bg-[#EAF3E3] px-3 py-1 text-xs font-semibold text-forest">{t(TAG_LABELS[tag])}</li>)}
        {org.tags.length === 0 && <li className="text-xs text-muted">{t("No offering is recorded yet.")}</li>}
      </ul>
      <Link href={`/plant-trees/organisation?id=${org.id}${returnTo ? `&returnTo=${encodeURIComponent(returnTo)}` : ""}`} data-open-org className="mt-auto inline-flex min-h-10 items-center justify-center self-start rounded-full bg-forest px-5 text-sm font-semibold text-white">{t("View profile")}</Link>
    </article>
  );
}

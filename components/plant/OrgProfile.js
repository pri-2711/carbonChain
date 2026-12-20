"use client";

import Link from "next/link";
import { useState } from "react";
import { useT } from "@/components/i18n/LanguageProvider";
import { CARD, Notice, OUTLINE, PageShell, SOLID } from "@/components/assess/ui";
import { enquiryMessage, geoLink, orgById, osmSearchLink, TAG_LABELS, telLink } from "@/lib/drives";
import MessageComposer from "./MessageComposer";
import { CONFIRM_FIRST, SMALL, useQuery } from "./parts";

const longDate = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

function Section({ title, children, id }) {
  return (
    <section id={id} className={`${CARD} flex flex-col gap-3 p-5 sm:p-6`}>
      <h2 className="font-heading text-xl font-bold text-forest">{title}</h2>
      {children}
    </section>
  );
}

export default function OrgProfile() {
  const t = useT();
  const query = useQuery();
  const [writing, setWriting] = useState(false);
  const returnTo = query?.get("returnTo") === "/calculator?results=1" ? "/calculator?results=1" : null;
  const back = returnTo
    ? <Link href={returnTo} data-back-results className={`${OUTLINE} min-h-11 px-5 text-sm`}>{t("Back to Results")}</Link>
    : <Link href="/plant-trees" className={`${OUTLINE} min-h-11 px-5 text-sm`}>{t("Back to organisations")}</Link>;
  if (!query) return <PageShell title={t("Plant trees with an organisation")} action={back}><p role="status" className="text-muted">{t("Loading…")}</p></PageShell>;
  const org = orgById(query.get("id"));
  if (!org) {
    return (
      <PageShell title={t("Plant trees with an organisation")} action={back}>
        <Notice><span data-no-org>{t("We could not find that organisation.")}</span></Notice>
      </PageShell>
    );
  }
  const c = org.contact;
  const BUTTON = `${OUTLINE} ${SMALL}`;
  const hasContact = c.phones.length > 0 || c.email || c.website || c.mapQuery;
  return (
    <PageShell title={<span lang="en">{org.name}</span>} action={back}>
      <p className="-mt-3 text-sm font-semibold text-primary" lang="en">{org.type} · {org.area}</p>
      <p className="text-sm text-muted">{t(CONFIRM_FIRST)}</p>

      <Section title={t("Contact")} id="contact">
        {!hasContact && <p className="text-sm text-muted">{t("No public contact details are on record for this organisation.")}</p>}
        <div className="flex flex-col gap-2">
          {c.phones.map((p) => (
            <p key={p.number} className="flex flex-wrap items-center gap-3 text-sm">
              <a data-call href={telLink(p.number)} className={`${SOLID} ${SMALL}`}>{t("Call")} <span lang="en" className="ml-1">{p.number}</span></a>
              <span lang="en" className="text-muted">{p.label}</span>
            </p>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {c.email && <a data-email href={`mailto:${c.email}`} className={BUTTON}>{t("Write an email")}</a>}
          {c.website && <a data-website href={c.website} target="_blank" rel="noopener noreferrer" className={BUTTON}>{t("Website")}</a>}
          {c.mapQuery && <a data-map href={geoLink(c.mapQuery)} className={BUTTON}>{t("Show on the map")}</a>}
          {c.mapQuery && <a data-map-web href={osmSearchLink(c.mapQuery)} target="_blank" rel="noopener noreferrer" className={BUTTON}>{t("Open in OpenStreetMap")}</a>}
        </div>
        {c.email && <p lang="en" className="text-xs text-muted">{c.email}</p>}
        {org.location && <p lang="en" className="text-xs text-muted">{org.location}</p>}
      </Section>

      <Section title={t("Plantation activities and programmes")}>
        <ul lang="en" className="list-disc pl-5 text-sm text-text">{org.activities.map((a) => <li key={a}>{a}</li>)}</ul>
        <ul className="flex flex-wrap gap-2" aria-label={t("What it offers")}>
          {org.tags.map((tag) => <li key={tag} className="rounded-full bg-[#EAF3E3] px-3 py-1 text-xs font-semibold text-forest">{t(TAG_LABELS[tag])}</li>)}
        </ul>
        <ul lang="en" className="flex flex-col gap-1 text-xs text-muted">{org.tags.map((tag) => <li key={tag}>{t(TAG_LABELS[tag])}: {org.tagBasis[tag]}</li>)}</ul>
      </Section>

      {org.tracking && (
        <Section title={t("Following your trees")} id="tracking">
          <p lang="en" className="text-sm text-text">{org.tracking.how}</p>
          <a data-tracking-link href={org.tracking.url} target="_blank" rel="noopener noreferrer" className={`${BUTTON} self-start`}>{t("Official tracking information")}</a>
        </Section>
      )}

      <Section title={t("Take part")}>
        <div className="flex flex-wrap gap-2">
          <Link data-plan-with href={`/plant-trees/drive?new=1&org=${org.id}`} className={`${SOLID} ${SMALL}`}>{t("Plan a drive")}</Link>
          <button type="button" data-write-message aria-expanded={writing} onClick={() => setWriting(!writing)} className={BUTTON}>{t("Write a message")}</button>
        </div>
        {writing && <MessageComposer title={t("Message to {org}", { org: org.name })} initial={enquiryMessage(t, org.name)} subject={t("Planting trees with you")} email={c.email} onClose={() => setWriting(false)} />}
      </Section>

      {org.unverified.length > 0 && (
        <Section title={t("Not confirmed")}>
          <ul lang="en" className="list-disc pl-5 text-sm text-muted">{org.unverified.map((u) => <li key={u}>{u}</li>)}</ul>
        </Section>
      )}

      <details data-sources className={`${CARD} p-5 sm:p-6`}>
        <summary className="cursor-pointer font-heading text-xl font-bold text-forest">{t("Sources")}</summary>
        <ul className="mt-3 flex flex-col gap-3 text-sm">
          {org.sources.map((s) => (
            <li key={s.url} className="flex flex-col gap-0.5 break-words">
              <span lang="en" className="font-semibold text-text">{s.name}</span>
              <a lang="en" href={s.url} target="_blank" rel="noopener noreferrer" className="text-primary underline">{s.url}</a>
              <span className="text-xs text-muted">{t("Date checked")}: {longDate(s.checked)}</span>
            </li>
          ))}
        </ul>
      </details>
    </PageShell>
  );
}

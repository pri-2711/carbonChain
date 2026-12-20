"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useT } from "@/components/i18n/LanguageProvider";
import { CARD, Notice, OUTLINE, PageShell, SOLID } from "@/components/assess/ui";
import { num } from "@/components/results/format";
import { driveStatus, filterOrganisations, FILTERS, GROUPS, orgById, OWN, parseTreeTarget, percentAlive, latestCheck } from "@/lib/drives";
import { useLocale } from "@/components/assess/ui";
import OrgCard from "./OrgCard";
import { CarbonReminder, CONFIRM_FIRST, StorageNotice, useDrives, useQuery } from "./parts";

const STATUS_LABEL = { planned: "Planned", planted: "Planted", alive: "Alive at last check" };
export const STATUS_STYLE = { planned: "bg-[#EAF3E3] text-forest", planted: "bg-[#FFF1C9] text-[#5C4A0E]", alive: "bg-forest text-white" };

export function dateText(iso, locale) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

function Organisations({ target, strategy, returnTo }) {
  const t = useT();
  const [filter, setFilter] = useState("all");
  const shown = new Set(filterOrganisations(filter).map((o) => o.id));
  return (
    <div className="flex flex-col gap-6">
      {target && (
        <Notice tone="info"><span data-strategy-note>{t("To achieve this strategy, you need {n} established trees. Newly planted saplings count only after they have grown and you enter them in the Tree count step.", { n: num(target) })}</span></Notice>
      )}
      <p className="text-sm text-muted" data-confirm-reminder>{t(CONFIRM_FIRST)}</p>
      <div role="group" aria-label={t("Filter organisations")} className="flex flex-wrap gap-2">
        {FILTERS.map(([id, label]) => (
          <button key={id} type="button" data-filter={id} aria-pressed={filter === id} onClick={() => setFilter(id)}
            className={`min-h-10 cursor-pointer rounded-full border-[1.5px] px-4 text-sm font-semibold ${filter === id ? "border-forest bg-forest text-white" : "border-[#C5D6CB] bg-surface text-forest"}`}>{t(label)}</button>
        ))}
      </div>
      {shown.size === 0 && <Notice tone="info"><span data-empty-filter>{t("No organisation matches this filter. Choose All to see every organisation.")}</span></Notice>}
      {GROUPS.map((g) => {
        const orgs = filterOrganisations(filter).filter((o) => o.group === g.id);
        if (!orgs.length) return null;
        return (
          <section key={g.id} data-group={g.id} className="flex flex-col gap-3">
            <h2 className="font-heading text-xl font-bold text-forest">{t(g.title)}</h2>
            <div className="grid gap-4 md:grid-cols-2">{orgs.map((o) => <OrgCard key={o.id} org={o} returnTo={returnTo} />)}</div>
          </section>
        );
      })}
    </div>
  );
}

function DriveItem({ drive }) {
  const t = useT();
  const locale = useLocale();
  const status = driveStatus(drive);
  const org = drive.org === OWN ? t("On our own") : orgById(drive.org)?.name;
  const last = latestCheck(drive);
  return (
    <li>
      <Link href={`/plant-trees/drive?id=${drive.id}`} data-drive={drive.id} className={`${CARD} flex flex-col gap-2 p-4 text-sm break-words transition hover:-translate-y-0.5 hover:shadow-lift`}>
        <span className="flex flex-wrap items-start justify-between gap-2">
          <strong className="font-heading text-base text-forest">{drive.name || t("Untitled drive")}</strong>
          <span data-status={status} className={`rounded-full px-3 py-1 text-xs font-bold ${STATUS_STYLE[status]}`}>{t(STATUS_LABEL[status])}{status === "alive" && last ? ` · ${percentAlive(last.alive, drive.plantedCount) ?? "—"}%` : ""}</span>
        </span>
        <span className="grid gap-x-4 gap-y-1 text-muted sm:grid-cols-2">
          <span>{t("Date")}: {drive.date ? dateText(drive.date, locale) : "—"}</span>
          <span>{t("Place")}: <span lang="en">{drive.place || "—"}</span></span>
          <span>{t("Saplings")}: {drive.saplings ?? "—"}</span>
          <span>{t("Organisation")}: <span lang="en">{org}</span></span>
        </span>
      </Link>
    </li>
  );
}

function Drives() {
  const t = useT();
  const { newest, status, saveFailed, ready } = useDrives();
  return (
    <div className="flex flex-col gap-5">
      <CarbonReminder />
      <StorageNotice status={status} saveFailed={saveFailed} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-heading text-xl font-bold text-forest">{t("Your plantation drives")}</h2>
        <Link href="/plant-trees/drive?new=1" data-plan-drive className={SOLID}>{t("Plan a drive")}</Link>
      </div>
      <p className="text-xs text-muted">{t("Your drives are kept only on this device. They are not sent anywhere.")}</p>
      {ready && newest.length === 0 && (
        <div data-no-drives className={`${CARD} flex flex-col items-start gap-3 p-6`}>
          <p className="font-semibold text-forest">{t("You have not planned any drive yet.")}</p>
          <p className="text-sm text-muted">{t("Plan a plantation drive to keep its date, place and saplings in one place, then note how many survive.")}</p>
        </div>
      )}
      <ul className="grid gap-3 md:grid-cols-2">{newest.map((d) => <DriveItem key={d.id} drive={d} />)}</ul>
    </div>
  );
}

export default function PlantTrees() {
  const t = useT();
  const query = useQuery();
  const [tab, setTab] = useState("orgs");
  useEffect(() => { if (query?.get("tab") === "drives") setTab("drives"); }, [query]);
  const target = parseTreeTarget(query?.get("trees"));
  const returnTo = query?.get("returnTo") === "/calculator?results=1" ? "/calculator?results=1" : null;
  const tabs = [["orgs", "Organisations"], ["drives", "My Plantation Drives"]];
  return (
    <PageShell title={t("Plant trees with an organisation")} intro={t("Discover organisations, participate in plantation drives, and keep track of the trees you plant.")}
      action={returnTo ? <Link href={returnTo} data-back-results className={`${OUTLINE} min-h-11 px-5 text-sm`}>{t("Back to Results")}</Link> : undefined}>
      <div role="tablist" aria-label={t("Plant trees with an organisation")} className="flex flex-wrap gap-2">
        {tabs.map(([id, label]) => (
          <button key={id} type="button" role="tab" id={`tab-${id}`} data-tab={id} aria-selected={tab === id} onClick={() => setTab(id)}
            className={`min-h-11 cursor-pointer rounded-full border-[1.5px] px-6 text-[15px] font-semibold ${tab === id ? "border-forest bg-forest text-white" : "border-[#C5D6CB] bg-surface text-forest"}`}>{t(label)}</button>
        ))}
      </div>
      {tab === "orgs" ? <Organisations target={target} returnTo={returnTo} /> : <Drives />}
    </PageShell>
  );
}

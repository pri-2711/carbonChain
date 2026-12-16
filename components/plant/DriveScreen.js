"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/components/i18n/LanguageProvider";
import { CARD, Field, INPUT, Notice, OUTLINE, PageShell, SOLID, useLocale } from "@/components/assess/ui";
import { driveStatus, latestCheck, newId, orgById, OWN, percentAlive, planMessage, sortedChecks, validateCheck, validatePlanted } from "@/lib/drives";
import DriveForm from "./DriveForm";
import MessageComposer from "./MessageComposer";
import { STATUS_STYLE, dateText } from "./PlantTrees";
import { CarbonReminder, ConfirmDialog, DANGER, SMALL, StorageNotice, useDrives, useQuery } from "./parts";

const STATUS_LABEL = { planned: "Planned", planted: "Planted", alive: "Alive at last check" };
const BUTTON = `${OUTLINE} ${SMALL}`;
const today = () => new Date().toISOString().slice(0, 10);

function Row({ label, children }) {
  return <div className="flex flex-wrap gap-x-2"><dt className="font-semibold text-text">{label}:</dt><dd className="text-muted">{children}</dd></div>;
}

// After the drive: record what was really planted, then check how many are alive. None of this touches carbon figures.
function AfterDrive({ drive, update }) {
  const t = useT();
  const locale = useLocale();
  const [planted, setPlanted] = useState({ count: drive.plantedCount === null ? (drive.saplings === null ? "" : String(drive.saplings)) : String(drive.plantedCount), date: drive.plantedDate || today() });
  const [plantedErrors, setPlantedErrors] = useState({});
  const [warn, setWarn] = useState(false);
  const [check, setCheck] = useState({ alive: "", date: today() });
  const [checkErrors, setCheckErrors] = useState({});
  const [removing, setRemoving] = useState(null);
  const err = (errors, key) => errors[key] && <span role="alert" data-error={key} className="text-xs font-semibold text-[#9B2C1F]">{t(errors[key])}</span>;

  const patch = (fields) => update((all) => all.map((d) => (d.id === drive.id ? { ...d, ...fields } : d)));

  const markPlanted = (e) => {
    e.preventDefault();
    const { errors, warning, value } = validatePlanted(planted, drive.saplings);
    setPlantedErrors(errors);
    if (!value) return;
    if (warning && !warn) { setWarn(true); return; } // more than planned: say so, and save only after the user presses again
    setWarn(false);
    patch({ planted: true, plantedCount: value.count, plantedDate: value.date });
  };

  const addCheck = (e) => {
    e.preventDefault();
    const { errors, value } = validateCheck(check, drive);
    setCheckErrors(errors);
    if (!value) return;
    patch({ checks: [...drive.checks, { id: newId(), ...value }] });
    setCheck({ alive: "", date: today() });
  };

  if (!drive.planted) {
    return (
      <section data-after className={`${CARD} flex flex-col gap-3 p-5 sm:p-6`}>
        <h2 className="font-heading text-xl font-bold text-forest">{t("After the drive")}</h2>
        {drive.plantedCount !== null && <p className="text-sm text-muted" data-earlier-record>{t("An earlier planting record is kept: {n} planted on {date}. Marking it planted again will start from it.", { n: drive.plantedCount, date: dateText(drive.plantedDate, locale) })}</p>}
        <form noValidate onSubmit={markPlanted} className="flex flex-col gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("Saplings actually planted")}><input data-f="plantedCount" type="text" inputMode="numeric" value={planted.count} onChange={(e) => { setWarn(false); setPlanted({ ...planted, count: e.target.value }); }} className={INPUT} />{err(plantedErrors, "count")}</Field>
            <Field label={t("Date of planting")}><input data-f="plantedDate" type="date" value={planted.date} onChange={(e) => setPlanted({ ...planted, date: e.target.value })} className={INPUT} />{err(plantedErrors, "date")}</Field>
          </div>
          {warn && <Notice><span role="alert" data-warn-more>{t("You planned {planned} saplings but entered {n}. Press “Mark as planted” again if that is correct.", { planned: drive.saplings, n: planted.count })}</span></Notice>}
          <button type="submit" data-mark-planted className={`${SOLID} self-start`}>{t("Mark as planted")}</button>
        </form>
      </section>
    );
  }

  const checks = sortedChecks(drive);
  const last = latestCheck(drive);
  const pct = last ? percentAlive(last.alive, drive.plantedCount) : null;
  return (
    <section data-after className={`${CARD} flex flex-col gap-4 p-5 sm:p-6`}>
      <h2 className="font-heading text-xl font-bold text-forest">{t("After the drive")}</h2>
      <p data-planted-summary className="text-sm text-text">{t("{n} saplings planted on {date}.", { n: drive.plantedCount, date: dateText(drive.plantedDate, locale) })}</p>

      <div className="flex flex-col gap-2 rounded-2xl bg-[#EAF3E3] p-4" data-latest>
        <h3 className="font-heading text-base font-bold text-forest">{t("Latest survival check")}</h3>
        {last ? (
          <p className="text-sm text-forest">
            <strong data-latest-alive>{t("{n} alive", { n: last.alive })}</strong> · {dateText(last.date, locale)}
            {pct !== null ? <> · <strong data-latest-percent>{pct}%</strong> {t("of those planted")}</> : <> · <span data-no-percent>{t("Percentage not available because the planted count is zero.")}</span></>}
          </p>
        ) : <p className="text-sm text-muted">{t("No survival check yet.")}</p>}
      </div>

      <form noValidate onSubmit={addCheck} className="flex flex-col gap-3">
        <h3 className="font-heading text-base font-bold text-forest">{t("Add a survival check")}</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("Saplings alive")}><input data-f="alive" type="text" inputMode="numeric" value={check.alive} onChange={(e) => setCheck({ ...check, alive: e.target.value })} className={INPUT} />{err(checkErrors, "alive")}</Field>
          <Field label={t("Date of the check")}><input data-f="checkDate" type="date" value={check.date} onChange={(e) => setCheck({ ...check, date: e.target.value })} className={INPUT} />{err(checkErrors, "date")}</Field>
        </div>
        <button type="submit" data-add-check className={`${SOLID} self-start`}>{t("Add check")}</button>
      </form>

      {checks.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="font-heading text-base font-bold text-forest">{t("All survival checks")}</h3>
          <ol data-checks className="flex flex-col gap-2">
            {checks.map((c) => (
              <li key={c.id} data-check className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E1EAE3] px-3 py-2 text-sm">
                <span>{dateText(c.date, locale)} · {t("{n} alive", { n: c.alive })} · {percentAlive(c.alive, drive.plantedCount) === null ? "—" : `${percentAlive(c.alive, drive.plantedCount)}%`}</span>
                <button type="button" data-remove-check onClick={() => setRemoving(c)} className="cursor-pointer text-sm font-semibold text-[#9B2C1F] underline">{t("Remove")}</button>
              </li>
            ))}
          </ol>
        </div>
      )}

      <button type="button" data-back-to-planned onClick={() => patch({ planted: false })} className={`${BUTTON} self-start`}>{t("Back to planned")}</button>
      <p className="text-xs text-muted">{t("Back to planned keeps the planting record and survival checks. They show again if you mark the drive as planted.")}</p>

      {removing && (
        <ConfirmDialog title={t("Remove this survival check?")} text={t("The check on {date} ({n} alive) will be removed.", { date: dateText(removing.date, locale), n: removing.alive })}
          confirmLabel={t("Remove check")} onCancel={() => setRemoving(null)} onConfirm={() => { patch({ checks: drive.checks.filter((c) => c.id !== removing.id) }); setRemoving(null); }} />
      )}
    </section>
  );
}

export default function DriveScreen() {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const query = useQuery();
  const { drives, update, status, saveFailed, ready } = useDrives();
  const [composer, setComposer] = useState(null); // "volunteers" | "org"
  const [deleting, setDeleting] = useState(false);

  const back = <Link href="/plant-trees?tab=drives" className={`${OUTLINE} min-h-11 px-5 text-sm`}>{t("Back to my drives")}</Link>;
  if (!query || !ready) return <PageShell title={t("Plantation drive")} action={back}><p role="status" className="text-muted">{t("Loading…")}</p></PageShell>;

  const id = query.get("id");
  const drive = drives.find((d) => d.id === id) ?? null;
  const editing = query.get("edit") === "1" || query.get("new") === "1";

  if (query.get("new") === "1") {
    const preset = orgById(query.get("org")) ? query.get("org") : OWN;
    return (
      <PageShell title={t("Plan a drive")} action={back}>
        <StorageNotice status={status} saveFailed={saveFailed} />
        <CarbonReminder />
        <DriveForm org={preset} onCancel={() => router.push("/plant-trees?tab=drives")}
          onSave={(fields) => {
            const created = { ...fields, id: newId(), createdAt: Date.now(), planted: false, plantedCount: null, plantedDate: "", checks: [] };
            update((all) => [...all, created]);
            router.replace(`/plant-trees/drive?id=${created.id}`);
          }} />
      </PageShell>
    );
  }

  if (!drive) {
    return (
      <PageShell title={t("Plantation drive")} action={back}>
        <Notice><span data-no-drive>{t("We could not find that drive on this device.")}</span></Notice>
      </PageShell>
    );
  }

  if (editing) {
    return (
      <PageShell title={t("Change the plan")} action={back}>
        <StorageNotice status={status} saveFailed={saveFailed} />
        <DriveForm initial={drive} onCancel={() => router.push(`/plant-trees/drive?id=${drive.id}`)}
          onSave={(fields) => { update((all) => all.map((d) => (d.id === drive.id ? { ...d, ...fields } : d))); router.replace(`/plant-trees/drive?id=${drive.id}`); }} />
      </PageShell>
    );
  }

  const org = drive.org === OWN ? null : orgById(drive.org);
  const st = driveStatus(drive);
  const dText = drive.date ? dateText(drive.date, locale) : "";
  const subject = drive.name || t("Plantation drive");
  return (
    <PageShell title={drive.name || t("Untitled drive")} action={back}>
      <StorageNotice status={status} saveFailed={saveFailed} />
      <CarbonReminder />
      <section className={`${CARD} flex flex-col gap-3 p-5 sm:p-6`}>
        <span data-status={st} className={`self-start rounded-full px-3 py-1 text-xs font-bold ${STATUS_STYLE[st]}`}>{t(STATUS_LABEL[st])}</span>
        <dl className="flex flex-col gap-1.5 text-sm break-words">
          <Row label={t("Date")}>{dText || "—"}</Row>
          <Row label={t("Place")}><span lang="en">{drive.place || "—"}</span></Row>
          <Row label={t("Saplings")}>{drive.saplings ?? "—"}</Row>
          <Row label={t("Species")}>{drive.species ? t(drive.species) : "—"}</Row>
          <Row label={t("Organisation")}><span lang="en">{org ? org.name : t("On our own")}</span></Row>
          {drive.notes && <Row label={t("Notes")}><span lang="en" className="whitespace-pre-line">{drive.notes}</span></Row>}
        </dl>
        <div className="flex flex-wrap gap-2 pt-1">
          <button type="button" data-share-plan aria-expanded={composer === "volunteers"} onClick={() => setComposer(composer === "volunteers" ? null : "volunteers")} className={BUTTON}>{t("Share the plan")}</button>
          {org && <button type="button" data-send-to aria-expanded={composer === "org"} onClick={() => setComposer(composer === "org" ? null : "org")} className={BUTTON}>{t("Send it to {org}", { org: org.name })}</button>}
          <Link href={`/plant-trees/drive?id=${drive.id}&edit=1`} data-change-plan className={`${BUTTON} inline-flex items-center justify-center rounded-full border-[1.5px] border-[#C5D6CB] bg-surface font-semibold text-forest`}>{t("Change the plan")}</Link>
          <button type="button" data-delete-drive onClick={() => setDeleting(true)} className={`${DANGER} ${SMALL}`}>{t("Delete this drive")}</button>
        </div>
        {composer === "volunteers" && <MessageComposer key="v" title={t("Share the plan")} subject={subject} initial={planMessage(t, drive, { dateText: dText })} onClose={() => setComposer(null)} />}
        {composer === "org" && org && <MessageComposer key="o" title={t("Send it to {org}", { org: org.name })} subject={subject} email={org.contact.email} initial={planMessage(t, drive, { orgName: org.name, dateText: dText })} onClose={() => setComposer(null)} />}
      </section>

      <AfterDrive key={`${drive.id}-${drive.planted}`} drive={drive} update={update} />

      {deleting && (
        <ConfirmDialog title={t("Delete this drive?")} text={t("“{name}” and its planting and survival records will be removed from this device. This cannot be undone.", { name: drive.name || t("Untitled drive") })}
          confirmLabel={t("Delete")} onCancel={() => setDeleting(false)}
          onConfirm={() => { update((all) => all.filter((d) => d.id !== drive.id)); router.replace("/plant-trees?tab=drives"); }} />
      )}
    </PageShell>
  );
}

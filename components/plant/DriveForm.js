"use client";

import { useState } from "react";
import { useT } from "@/components/i18n/LanguageProvider";
import { Field, INPUT, Notice, OUTLINE, SOLID } from "@/components/assess/ui";
import { ORGANISATIONS, OWN, SPECIES, validateDrive } from "@/lib/drives";

const toForm = (d) => ({ name: d.name, date: d.date, place: d.place, saplings: d.saplings === null ? "" : String(d.saplings), species: d.species, org: d.org, notes: d.notes });
export const EMPTY = { name: "", date: "", place: "", saplings: "", species: "", org: OWN, notes: "" };

/** Plan a drive, or change one. Nothing entered is discarded when validation fails: the form keeps every value. */
export default function DriveForm({ initial = null, org = OWN, onSave, onCancel }) {
  const t = useT();
  const [form, setForm] = useState(initial ? toForm(initial) : { ...EMPTY, org });
  const [errors, setErrors] = useState({});
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const err = (key) => errors[key] && <span role="alert" data-error={key} className="text-xs font-semibold text-[#9B2C1F]">{t(errors[key])}</span>;

  const submit = (e) => {
    e.preventDefault();
    const { errors: found, drive } = validateDrive(form);
    setErrors(found);
    if (drive) onSave(drive);
  };

  return (
    <form data-drive-form noValidate onSubmit={submit} className="flex flex-col gap-4 rounded-3xl bg-surface p-5 shadow-soft sm:p-8">
      {errors.form && <Notice><span role="alert" data-error="form">{t(errors.form)}</span></Notice>}
      <p className="text-sm text-muted">{t("All fields are optional, but enter at least a name, a date, a place or a number of saplings.")}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("Drive name")}><input data-f="name" type="text" maxLength={200} value={form.name} onChange={set("name")} className={INPUT} />{err("name")}</Field>
        <Field label={t("Day (choose from the calendar)")}><input data-f="date" type="date" min="2000-01-01" max="2100-12-31" value={form.date} onChange={set("date")} className={INPUT} />{err("date")}</Field>
        <Field label={t("Place")}><input data-f="place" type="text" maxLength={400} value={form.place} onChange={set("place")} className={INPUT} />{err("place")}</Field>
        <Field label={t("Number of saplings")}><input data-f="saplings" type="text" inputMode="numeric" value={form.saplings} onChange={set("saplings")} className={INPUT} />{err("saplings")}</Field>
        <Field label={t("Species")}>
          <select data-f="species" value={form.species} onChange={set("species")} className={INPUT}>
            <option value="">{t("Not chosen yet")}</option>
            {SPECIES.map((s) => <option key={s} value={s}>{t(s)}</option>)}
          </select>
          {err("species")}
        </Field>
        <Field label={t("Organisation")}>
          <select data-f="org" value={form.org} onChange={set("org")} className={INPUT}>
            {ORGANISATIONS.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            <option value={OWN}>{t("On our own")}</option>
          </select>
          {err("org")}
        </Field>
      </div>
      <Field label={t("Notes")}><textarea data-f="notes" rows={4} maxLength={2000} value={form.notes} onChange={set("notes")} className={`${INPUT} resize-y`} />{err("notes")}</Field>
      <div className="flex flex-wrap justify-between gap-3">
        <button type="button" onClick={onCancel} className={OUTLINE}>{t("Cancel")}</button>
        <button type="submit" data-save-drive className={SOLID}>{t("Save drive")}</button>
      </div>
    </form>
  );
}

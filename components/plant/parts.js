"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "@/components/i18n/LanguageProvider";
import { OUTLINE, SOLID } from "@/components/assess/ui";
import { loadDrives, newestFirst, saveDrives, STORAGE_KEY } from "@/lib/drives";

export const CAREFUL = "Newly planted saplings are not included in your carbon results. Only established trees count, once they have grown and you enter them in the Tree count step.";
export const CONFIRM_FIRST = "Please contact the organisation and confirm availability and details before visiting or participating.";
export const DANGER = "inline-flex min-h-12 cursor-pointer items-center justify-center rounded-full border-[1.5px] border-[#9B2C1F] bg-surface px-7 text-[15px] font-semibold text-[#9B2C1F]";
export const SMALL = "min-h-10 px-4 text-sm";

export function CarbonReminder() {
  const t = useT();
  return <p data-carbon-reminder role="note" className="rounded-2xl border border-leaf bg-[#EAF3E3] px-4 py-3 text-sm leading-normal text-forest">{t(CAREFUL)}</p>;
}

/** Search parameters of the current page. They follow in-app navigation (needs a Suspense boundary around the page). */
export function useQuery() {
  return useSearchParams();
}

/** The drives kept on this device. update(fn) saves the result of fn(drives) and reports whether the browser stored it. */
export function useDrives() {
  const [state, setState] = useState({ drives: [], status: "ok", ready: false, saveFailed: false });
  useEffect(() => {
    const read = () => setState((s) => ({ ...s, ...loadDrives(), ready: true }));
    read();
    const onStorage = (e) => { if (e.key === STORAGE_KEY || e.key === null) read(); };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  const latest = useRef(state.drives);
  latest.current = state.drives;
  const update = useCallback((fn) => {
    const next = fn(latest.current);
    latest.current = next;
    const saved = saveDrives(next);
    setState((s) => ({ ...s, drives: next, saveFailed: !saved })); // kept for this visit even if the browser would not store it
    return saved;
  }, []);
  return { ...state, update, newest: newestFirst(state.drives) };
}

export function StorageNotice({ status, saveFailed }) {
  const t = useT();
  if (saveFailed || status === "unavailable") return <p role="alert" data-storage-warning className="rounded-2xl border border-[#E8CF7A] bg-[#FFF6DB] px-4 py-3 text-sm text-[#5C4A0E]">{t("Your browser is not allowing Carbon Chain to save on this device, so your drives will be lost when you leave this page.")}</p>;
  if (status === "damaged") return <p role="status" data-storage-warning className="rounded-2xl border border-[#E8CF7A] bg-[#FFF6DB] px-4 py-3 text-sm text-[#5C4A0E]">{t("Some saved drive information could not be read and was skipped.")}</p>;
  return null;
}

/** Asks before anything is removed. Nothing happens until Confirm is pressed. */
export function ConfirmDialog({ title, text, confirmLabel, onConfirm, onCancel }) {
  const t = useT();
  const cancel = useRef(null);
  useEffect(() => {
    cancel.current?.focus();
    const onKey = (e) => { if (e.key === "Escape") onCancel(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" data-confirm-overlay>
      <div role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" className="flex w-full max-w-md flex-col gap-4 rounded-3xl bg-surface p-6 shadow-lift">
        <h2 id="confirm-title" className="font-heading text-xl font-bold text-forest">{title}</h2>
        <p className="text-sm text-muted">{text}</p>
        <div className="flex flex-wrap justify-end gap-3">
          <button ref={cancel} type="button" data-confirm-cancel onClick={onCancel} className={OUTLINE}>{t("Cancel")}</button>
          <button type="button" data-confirm-yes onClick={onConfirm} className={SOLID.replace("bg-forest", "bg-[#9B2C1F]")}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}

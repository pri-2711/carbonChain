"use client";

import { useEffect, useState } from "react";
import { useT } from "@/components/i18n/LanguageProvider";
import { INPUT, OUTLINE, SOLID } from "@/components/assess/ui";
import { mailtoLink, whatsappShareLink } from "@/lib/drives";
import { SMALL } from "./parts";

/**
 * An editable message. Nothing is sent by Carbon Chain: each button opens the user's own email, WhatsApp or sharing app
 * with the message filled in, and the user reviews and sends it there.
 * props: initial text, subject, email (the organisation's public address, if any), onClose.
 */
export default function MessageComposer({ initial, subject, email = null, title, onClose }) {
  const t = useT();
  const [text, setText] = useState(initial);
  const [canShare, setCanShare] = useState(false);
  const [note, setNote] = useState("");
  useEffect(() => setCanShare(typeof navigator !== "undefined" && typeof navigator.share === "function"), []);

  const share = async () => {
    try { await navigator.share({ title: subject, text }); } catch { /* the user closed the share sheet */ }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setNote(t("Copied. Paste it into any app.")); } catch { setNote(t("Could not copy. Select the text and copy it yourself.")); }
  };

  return (
    <section data-composer className="flex flex-col gap-3 rounded-2xl border-[1.5px] border-[#C5D6CB] bg-[#F9FBF7] p-4">
      <h3 className="font-heading text-base font-bold text-forest">{title}</h3>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold text-text">{t("Message (you can edit it)")}</span>
        <textarea data-message value={text} onChange={(e) => setText(e.target.value)} rows={9} className={`${INPUT} resize-y`} />
      </label>
      <p className="text-xs text-muted">{t("Carbon Chain does not send anything. These buttons open your own apps with this message, and you review and send it there.")}</p>
      <div className="flex flex-wrap gap-2">
        <a data-send-email href={mailtoLink(email, subject, text)} className={`${SOLID} ${SMALL}`}>{t("Send by email")}</a>
        {canShare && <button type="button" data-share onClick={share} className={`${OUTLINE} ${SMALL}`}>{t("Share…")}</button>}
        <a data-share-whatsapp href={whatsappShareLink(text)} target="_blank" rel="noopener noreferrer" className={`${OUTLINE} ${SMALL}`}>{t("Share on WhatsApp")}</a>
        <button type="button" onClick={copy} className={`${OUTLINE} ${SMALL}`}>{t("Copy")}</button>
        {onClose && <button type="button" onClick={onClose} className={`${OUTLINE} ${SMALL}`}>{t("Close")}</button>}
      </div>
      {!email && <p className="text-xs text-muted">{t("No public email address is on record for this organisation, so choose who to send it to in your email app.")}</p>}
      {note && <p role="status" className="text-xs text-forest">{note}</p>}
    </section>
  );
}

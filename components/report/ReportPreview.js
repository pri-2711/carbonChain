"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useLanguage, useT } from "@/components/i18n/LanguageProvider";
import { Field, INPUT, Notice, OUTLINE, PageShell, SOLID } from "@/components/assess/ui";
import CommunityReport from "@/components/assess/CommunityReport";
import Report from "@/components/report/Report";
import { cleanFilename, defaultFilename, pdfFilename } from "@/lib/filename";
import { downloadReportPdf } from "@/lib/pdf-export";
import { readProfile } from "@/lib/profile";
import { readReport } from "@/lib/report-store";

const BACK = { household: "/calculator?results=1", village: "/assess/community?results=1", city: "/assess/community?results=1" };

// Report preview: shows exactly what the PDF will contain, lets the user name the file, then downloads it.
export default function ReportPreview() {
  const t = useT();
  const { lang } = useLanguage();
  const router = useRouter();
  const [saved, setSaved] = useState(undefined); // undefined while reading, null when there is nothing to show
  const [location, setLocation] = useState(null);
  const [filename, setFilename] = useState("");
  const [touched, setTouched] = useState(false);
  const [state, setState] = useState({ status: "idle" });
  const sheet = useRef(null);

  useEffect(() => {
    const report = readReport();
    setSaved(report ?? null);
    if (!report) return;
    if (report.kind === "household") {
      const p = readProfile();
      if (p.state && p.district) setLocation({ city: p.city, district: p.district, state: p.state });
      setFilename(defaultFilename(report.name, "household"));
    } else {
      setFilename(defaultFilename(report.data.details.name, report.kind));
    }
  }, []);

  const autoFilled = useMemo(() => new Set(saved?.autoFilled ?? []), [saved]);
  const final = pdfFilename(filename);
  const empty = touched && !final;
  const back = BACK[saved?.kind] ?? "/home";

  const download = async () => {
    setTouched(true);
    if (!final || !sheet.current) return;
    setState({ status: "working" });
    try {
      const title = saved.kind === "household" ? t("Household Carbon Footprint Report") : t(saved.kind === "city" ? "City Carbon Footprint Report" : "Village Carbon Footprint Report");
      const { pages } = await downloadReportPdf(sheet.current, final, { title, subject: "Carbon Chain" });
      setState({ status: "done", filename: final, pages });
    } catch {
      setState({ status: "failed" });
    }
  };

  const shell = (body) => (
    <PageShell title={t("Report preview")} intro={t("This is the report as it will appear in the PDF. Name the file, then download it.")}
      action={<Link href={back} data-back-results className={`${OUTLINE} min-h-11 px-5 text-sm`}>{t("Back to Results")}</Link>}>
      {body}
    </PageShell>
  );

  if (saved === undefined) return shell(<p role="status" className="text-muted">{t("Loading…")}</p>);
  if (saved === null) {
    return shell(
      <div className="flex flex-col items-start gap-4" data-no-report>
        <Notice>{t("There is no report to preview. Finish an assessment first, then choose Save as PDF.")}</Notice>
        <Link href="/home" className={SOLID}>{t("Back to Home")}</Link>
      </div>,
    );
  }

  return shell(
    <>
      <section className="flex flex-col gap-3 rounded-3xl bg-surface p-5 shadow-soft sm:p-6">
        <Field label={t("File name")} hint={final ? t("It will be saved as {name}", { name: final }) : t("Enter a file name. “.pdf” is added for you.")}>
          <input data-filename type="text" value={filename} maxLength={140} spellCheck={false} autoComplete="off" aria-invalid={empty}
            onChange={(e) => { setFilename(e.target.value); setTouched(true); setState({ status: "idle" }); }} className={INPUT} />
        </Field>
        {empty && <p role="alert" data-filename-error className="text-sm font-semibold text-[#9B2C1F]">{t("The file name cannot be empty. Characters that are not allowed in file names are removed.")}</p>}
        {filename && cleanFilename(filename) !== filename.replace(/\.pdf$/i, "").trim() && final && (
          <p className="text-xs text-muted">{t("Characters that are not allowed in file names were removed or replaced.")}</p>
        )}
        <div className="flex flex-wrap justify-between gap-3">
          <button type="button" onClick={() => router.push(back)} className={OUTLINE}>{t("Back to Results")}</button>
          <button type="button" data-download-pdf disabled={state.status === "working"} onClick={download} className={SOLID}>
            {state.status === "working" ? t("Preparing PDF…") : t("Download PDF")}
          </button>
        </div>
        {state.status === "done" && <Notice tone="info"><span data-download-done>{t("Downloaded {name}", { name: state.filename })}</span></Notice>}
        {state.status === "failed" && <Notice><span role="alert">{t("The PDF could not be created. Please try again.")}</span></Notice>}
      </section>

      <div className="overflow-x-auto rounded-3xl bg-[#DCE7D8] p-3 sm:p-6" data-preview>
        <div className="mx-auto w-[794px] max-w-none bg-white px-10 py-0 shadow-lift">
          <div ref={sheet} className="bg-white">
            {saved.kind === "household"
              ? <Report result={saved.result} values={saved.values} autoFilled={autoFilled} plans={saved.plans ?? {}} name={saved.name ?? ""} strategy={saved.strategy} location={location} />
              : <CommunityReport data={saved.data} strategy={saved.strategy} />}
          </div>
        </div>
      </div>
    </>,
  );
}

"use client";
// Turns the report on screen into a downloadable A4 PDF. Browser only; nothing is sent anywhere.
// The PDF is a picture of the same element the preview shows, so the two always match, and Gujarati and Hindi text
// comes out exactly as the page draws it. The text in the PDF is therefore not selectable.
import { planPages } from "./pdf-pages.js";

const PAGE = { w: 210, h: 297, margin: 12 }; // millimetres
const BLOCKS = "tr, li, h1, h2, h3, header, p, svg"; // keep text blocks and each graph together across pages
const SCALE = 2;

/** @param element the report sheet. @param filename e.g. "Carbon_Chain_John_Report.pdf". @param meta title and language for the PDF properties. */
export async function downloadReportPdf(element, filename, meta = {}) {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas-pro"), import("jspdf")]);
  await document.fonts?.ready;

  const width = element.offsetWidth;
  const total = element.scrollHeight;
  const origin = element.getBoundingClientRect().top;
  const blocks = [...element.querySelectorAll(BLOCKS)].map((el) => {
    const r = el.getBoundingClientRect();
    return { top: r.top - origin, bottom: r.bottom - origin };
  });
  const pageHeight = ((PAGE.h - 2 * PAGE.margin) / (PAGE.w - 2 * PAGE.margin)) * width; // px of report per page
  const pages = planPages(blocks, total, pageHeight);

  const canvas = await html2canvas(element, { scale: SCALE, backgroundColor: "#ffffff", useCORS: true, logging: false, width, height: total, windowWidth: width });
  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true });
  pdf.setProperties({ title: meta.title ?? "Carbon Chain report", creator: "Carbon Chain", subject: meta.subject ?? "" });
  const mmWidth = PAGE.w - 2 * PAGE.margin;
  pages.forEach((p, i) => {
    const sy = Math.round(p.start * SCALE);
    const sh = Math.max(1, Math.min(Math.round((p.end - p.start) * SCALE), canvas.height - sy));
    const slice = document.createElement("canvas");
    slice.width = canvas.width;
    slice.height = sh;
    const ctx = slice.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, slice.width, slice.height);
    ctx.drawImage(canvas, 0, sy, canvas.width, sh, 0, 0, canvas.width, sh);
    if (i) pdf.addPage();
    pdf.addImage(slice.toDataURL("image/jpeg", 0.92), "JPEG", PAGE.margin, PAGE.margin, mmWidth, (sh / canvas.width) * mmWidth, undefined, "FAST");
    slice.width = slice.height = 0;
  });
  pdf.save(filename); // starts the browser download with this name; nothing opens or prints
  return { pages: pages.length };
}

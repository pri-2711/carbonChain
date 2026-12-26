import test from "node:test";
import assert from "node:assert/strict";
import { cleanFilename, defaultFilename, pdfFilename } from "../lib/filename.js";
import { planPages } from "../lib/pdf-pages.js";
import { kg } from "../components/results/format.js";

test("signed net debit keeps its minus sign in report and result formatting", () => {
  assert.equal(kg(-100), "-100.00");
});

test("file names: .pdf is added once, spaces become underscores", () => {
  assert.equal(pdfFilename("My Report"), "My_Report.pdf");
  assert.equal(pdfFilename("My_Report.pdf"), "My_Report.pdf");
  assert.equal(pdfFilename("My_Report.PDF.pdf"), "My_Report.pdf");
  assert.equal(pdfFilename("  John   Smith  "), "John_Smith.pdf");
});

test("file names: characters not allowed in file names are removed", () => {
  assert.equal(pdfFilename('a<b>c:d"e/f\\g|h?i*j'), "abcdefghij.pdf");
  assert.equal(pdfFilename("../../etc/passwd"), "etcpasswd.pdf", "no path parts");
  assert.equal(pdfFilename("report\u0000\n.pdf"), "report.pdf");
  assert.equal(pdfFilename("con"), "_con.pdf", "a name Windows reserves");
  assert.equal(pdfFilename("...hidden..."), "hidden.pdf");
  assert.equal(pdfFilename("x".repeat(300)).length, 104);
});

test("file names: an empty or unusable name is refused", () => {
  for (const bad of ["", "   ", ".pdf", "...", '<>:"/\\|?*', null, undefined]) assert.equal(pdfFilename(bad), null, String(bad));
});

test("file names keep Gujarati and Hindi letters", () => {
  assert.equal(pdfFilename("રિપોર્ટ 1"), "રિપોર્ટ_1.pdf");
  assert.equal(pdfFilename("रिपोर्ट"), "रिपोर्ट.pdf");
});

test("default file names follow Carbon_Chain_<name>_Report.pdf", () => {
  assert.equal(defaultFilename("John Smith"), "Carbon_Chain_John_Smith_Report.pdf");
  assert.equal(defaultFilename(""), "Carbon_Chain_Household_Report.pdf");
  assert.equal(defaultFilename("Karjan", "village"), "Carbon_Chain_Karjan_Village_Report.pdf");
  assert.equal(defaultFilename("Surat", "city"), "Carbon_Chain_Surat_City_Report.pdf");
  assert.equal(pdfFilename(defaultFilename("John Smith")), defaultFilename("John Smith"), "a default is already clean");
});

test("page planning: a short report is one page; breaks avoid cutting a block", () => {
  assert.deepEqual(planPages([], 500, 1000), [{ start: 0, end: 500 }]);
  const blocks = [{ top: 0, bottom: 900 }, { top: 950, bottom: 1100 }, { top: 1100, bottom: 1500 }];
  const pages = planPages(blocks, 1500, 1000);
  assert.deepEqual(pages, [{ start: 0, end: 950 }, { start: 950, end: 1500 }]);
  assert.equal(pages.at(-1).end, 1500, "everything is covered");
  for (let i = 1; i < pages.length; i++) assert.equal(pages[i].start, pages[i - 1].end, "no gap or overlap");
});

test("page planning: a block taller than a page is cut at the page end", () => {
  assert.deepEqual(planPages([{ top: 100, bottom: 2600 }], 2600, 1000), [{ start: 0, end: 1000 }, { start: 1000, end: 2000 }, { start: 2000, end: 2600 }]);
});

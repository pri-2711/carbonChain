// Small, valid PDFs for the read-file tests, made here so that each test shows
// what its PDF says: lines of text on pages (Helvetica), or a page with only a
// picture on it, as a scanned bill has. tests/fixtures/locked-bill.pdf is
// textPdf(LOCKED_LINES) protected with a password by qpdf (see its test).

function build(objects) {
  let out = '%PDF-1.4\n';
  const offsets = [];
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(out, 'latin1'));
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) out += `${String(offset).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

const escape = (s) => s.replace(/[\\()]/g, (c) => `\\${c}`);

/** A PDF whose pages show these lines, top to bottom: textPdf([['line', …], …]). */
export function textPdf(pages) {
  // 1 the catalog, 2 the page tree, 3 the font, then each page and its text
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  const kids = [];
  for (const lines of pages) {
    const stream = ['BT', '/F1 12 Tf', '18 TL', '60 780 Td', ...lines.map((line) => `(${escape(line)}) Tj T*`), 'ET'].join('\n');
    const page = objects.length + 1;
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${page + 1} 0 R >>`);
    objects.push(`<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`);
    kids.push(`${page} 0 R`);
  }
  objects[1] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${kids.length} >>`;
  return build(objects);
}

/** A PDF with one page that shows only a small grey picture: no text at all. */
export function scannedPdf() {
  const pixels = Buffer.alloc(4 * 4 * 3, 200).toString('latin1');
  const stream = 'q 200 0 0 100 60 600 cm /Im1 Do Q';
  return build([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    `<< /Type /XObject /Subtype /Image /Width 4 /Height 4 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Length ${pixels.length} >>\nstream\n${pixels}\nendstream`,
  ]);
}

/** What tests/fixtures/locked-bill.pdf says, under its password. */
export const LOCKED_LINES = ['Paschim Gujarat Vij Company Ltd (sample)', 'Units consumed (kWh)    250'];

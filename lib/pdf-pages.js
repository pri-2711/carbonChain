// Splits a tall page into A4-sized pages without cutting through a block of text. Pure.
// blocks: [{ top, bottom }] positions (px, from the top of the report) of things that must not be cut: table rows, list items, headings.
// Returns [{ start, end }] in the same units. A block taller than a page is cut where the page ends.
export function planPages(blocks, total, pageHeight) {
  const pages = [];
  const sorted = [...blocks].sort((a, b) => a.top - b.top);
  let start = 0;
  while (start < total - 0.5) {
    let end = Math.min(start + pageHeight, total);
    if (end < total) {
      // move the cut up above any block it would split, repeating because the move can land inside another block
      for (let guard = 0; guard < 50; guard++) {
        const cut = sorted.find((b) => b.top < end - 0.5 && b.bottom > end + 0.5 && b.top > start + 1);
        if (!cut) break;
        end = cut.top;
      }
      if (end <= start + pageHeight * 0.25) end = Math.min(start + pageHeight, total); // nothing sensible to move to: cut at the page end
    }
    pages.push({ start, end });
    start = end;
  }
  return pages;
}

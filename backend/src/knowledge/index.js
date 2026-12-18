// Loads the approved knowledge files (knowledge/approved/*.md) once at start-up
// and splits them into sections. Read-only: nothing a user sends is ever
// written here. To change the knowledge, change the approved documentation,
// then these files, through a reviewed commit.

import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const APPROVED_DIR = fileURLToPath(new URL('./approved/', import.meta.url));

/**
 * @returns {{ id: string, file: string, title: string, sources: string, text: string }[]}
 */
export function loadApprovedKnowledge(dir = APPROVED_DIR) {
  const chunks = [];
  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .sort();
  for (const file of files) {
    const raw = readFileSync(path.join(dir, file), 'utf8');
    const sources = (raw.match(/^Sources:\s*(.+)$/m) || [])[1] ?? '';
    const docTitle = (raw.match(/^#\s+(.+)$/m) || [])[1] ?? file;
    const parts = raw.split(/^##\s+/m).slice(1);
    parts.forEach((part, i) => {
      const [heading, ...body] = part.split('\n');
      chunks.push({
        id: `${file.replace(/\.md$/, '')}#${i + 1}`,
        file,
        title: `${docTitle}: ${heading.trim()}`,
        sources,
        text: body.join('\n').trim(),
      });
    });
  }
  return Object.freeze(chunks.map(Object.freeze));
}

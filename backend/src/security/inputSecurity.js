// Input normalisation. Every piece of client text goes through normalizeText()
// before any check or model call, so look-alike and invisible characters
// cannot hide words from the checks.

// eslint-disable-next-line no-misleading-character-class -- a set of single invisible code points, not combined characters
const INVISIBLE = /[\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180E\u200B-\u200F\u202A-\u202E\u2060-\u206F\u3164\uFE00-\uFE0F\uFEFF\uFFA0]/g;
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g;
const TAGS = /[\u{E0000}-\u{E007F}]/gu; // Unicode tag characters (invisible ASCII smuggling)

export function normalizeText(text) {
  if (typeof text !== 'string') return '';
  return text
    .normalize('NFKC')
    .replace(TAGS, '')
    .replace(INVISIBLE, '')
    .replace(CONTROL, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Makes user text safe to place between the prompt's delimiter tags: it
 * cannot close a tag or open a new one.
 */
export function escapeForPrompt(text) {
  return String(text).replace(/</g, '‹').replace(/>/g, '›');
}

export function truncate(text, max) {
  return text.length <= max ? text : `${text.slice(0, max)}…`;
}

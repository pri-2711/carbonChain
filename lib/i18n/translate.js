// Translation lookup shared by any client. No React, no I/O beyond the message file.
// messages.json is keyed by the English text; a missing entry falls back to English.
import messages from "./messages.json" with { type: "json" };

export const LANGUAGES = [
  { code: "en", name: "English", locale: "en-IN" },
  { code: "gu", name: "ગુજરાતી", locale: "gu-IN" },
  { code: "hi", name: "हिन्दी", locale: "hi-IN" },
];

export const lookup = (lang, text) => (lang === "en" ? text : messages[text]?.[lang] ?? text);

// Splits the translated text at {name} placeholders, returning [text, value, text, ...].
export function parts(lang, text, params = {}) {
  return lookup(lang, text).split(/\{(\w+)\}/).map((piece, i) => (i % 2 ? (params[piece] ?? `{${piece}}`) : piece));
}

export const translate = (lang, text, params) => parts(lang, text, params).join("");

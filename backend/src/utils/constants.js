// Fixed texts and limits. They live only on the server; no request can change them.

/** The mandatory refusal (docs/chatbot/API_CONTRACT.md). Returned verbatim. */
export const REFUSAL_TEXT =
  "I'm Carbon Chain AI, your assistant for understanding household carbon footprints, emissions, sustainability and Net Zero solutions. I can help you with questions related to these topics. Please ask me something about your carbon footprint.";

/**
 * Server-written reply when an in-scope question could not be answered
 * reliably: the answer failed the accuracy checks twice, or there was no time
 * to revise it. Sent as a clarification, so it is never mistaken for the
 * out-of-scope refusal. Never model-generated.
 */
export const ANSWER_UNAVAILABLE_TEXT =
  "I couldn't put together a reliable answer to that just now. Could you ask it again, perhaps in a different way or one part at a time?";

/** Server-written clarifying question for vague requests. Never model-generated. */
export const CLARIFICATION_TEXT =
  "Could you tell me a bit more about what you'd like to know? I can help with your household carbon footprint, the Carbon Chain calculator and its results, emission factors, solar and tree offsets, and the three Net Zero options.";

/**
 * Fixed Hindi and Gujarati versions of the server-written replies, for
 * messages written in, or asking for, those languages
 * (docs/chatbot/TRANSLATIONS.md, to be checked by a fluent speaker). Returned
 * verbatim; never model-written. `untranslated` heads the checked English
 * answer when its translation could not be checked.
 */
export const LOCALIZED_TEXTS = Object.freeze({
  hi: Object.freeze({
    refusal:
      'मैं Carbon Chain AI हूँ, घर के कार्बन फ़ुटप्रिंट, उत्सर्जन, टिकाऊ जीवन और Net Zero समाधानों को समझने में आपका सहायक। मैं इन विषयों से जुड़े सवालों में आपकी मदद कर सकता हूँ। कृपया मुझसे अपने कार्बन फ़ुटप्रिंट के बारे में कुछ पूछिए।',
    unavailable: 'मैं अभी इसका भरोसेमंद जवाब तैयार नहीं कर सका। क्या आप इसे फिर से पूछ सकते हैं, शायद किसी दूसरे तरीके से या एक-एक हिस्सा करके?',
    clarification:
      'क्या आप थोड़ा और बता सकते हैं कि आप क्या जानना चाहते हैं? मैं आपके घर के कार्बन फ़ुटप्रिंट, Carbon Chain कैलकुलेटर और उसके नतीजों, उत्सर्जन कारकों, सोलर और पेड़ों से होने वाले ऑफ़सेट, और Net Zero के तीन विकल्पों में मदद कर सकता हूँ।',
    untranslated: 'इस जवाब का हिंदी अनुवाद भरोसे के साथ नहीं बन सका, इसलिए जवाब नीचे अंग्रेज़ी में है:',
  }),
  gu: Object.freeze({
    refusal:
      'હું Carbon Chain AI છું, ઘરના કાર્બન ફૂટપ્રિન્ટ, ઉત્સર્જન, ટકાઉ જીવનશૈલી અને Net Zero ઉકેલો સમજવામાં તમારો સહાયક. હું આ વિષયો સાથે જોડાયેલા પ્રશ્નોમાં તમારી મદદ કરી શકું છું. કૃપા કરીને મને તમારા કાર્બન ફૂટપ્રિન્ટ વિશે કંઈક પૂછો.',
    unavailable: 'હું હમણાં આનો વિશ્વસનીય જવાબ તૈયાર કરી શક્યો નહીં. શું તમે ફરીથી પૂછી શકો, કદાચ બીજી રીતે અથવા એક પછી એક ભાગમાં?',
    clarification:
      'તમે શું જાણવા માંગો છો તે થોડું વધુ જણાવી શકશો? હું તમારા ઘરના કાર્બન ફૂટપ્રિન્ટ, Carbon Chain કેલ્ક્યુલેટર અને તેના પરિણામો, ઉત્સર્જન પરિબળો, સોલર અને વૃક્ષોથી થતા ઓફસેટ, અને Net Zero ના ત્રણ વિકલ્પોમાં મદદ કરી શકું છું.',
    untranslated: 'આ જવાબનો ગુજરાતી અનુવાદ વિશ્વાસપૂર્વક બની શક્યો નહીં, તેથી જવાબ નીચે અંગ્રેજીમાં છે:',
  }),
});

export const LIMITS = Object.freeze({
  messageChars: 1000, // API_CONTRACT.md: 1 to 1,000 characters after trimming
  historyItems: 12, // API_CONTRACT.md: at most 12 earlier turns
  historyContentChars: 4000, // GUARDRAILS.md: each history entry at most 4,000 characters
  conversationIdChars: 128,
  // POST /api/transcribe: about a minute of speech. The app records mono AAC at
  // 64 kbit/s (about 0.5 MB a minute); 1.5 MB leaves room for phones that
  // record at a higher rate. Base64 makes the JSON body a third larger.
  audioBytes: 1_500_000,
  transcribeBodyBytes: '2100kb',
  transcriptChars: 1000, // the same as a chat message
  // POST /api/read-file: one photo or screenshot. The app sends a JPEG of at
  // most 1,600 pixels a side (usually well under 1 MB).
  fileBytes: 3_000_000,
  readFileBodyBytes: '4100kb',
  // A PDF bill (16 December 2026), within the same 3 MB: the text of its
  // first pages only, at most this much of it to the model, and no longer
  // than this to read.
  pdfPages: 3,
  pdfTextChars: 6000,
  pdfReadMs: 10_000,
  bodyBytes: '96kb', // 12 × 4,000 characters of history, the message and 30 saved calculations (about 0.7 kB each) fit
  calculations: 30, // API_CONTRACT.md: at most 30 saved calculations per request
  contextUserTurns: 6, // earlier user turns given to the models as context
  contextTurnChars: 600, // each earlier turn is cut to this length
  replyChars: 3000, // longer generated replies are rejected, not shown
});

export const PIPELINE_DEADLINE_MS = 25_000; // for English; the apps give up after 45 s
// Hindi and Gujarati: a translation into English first and one back last.
export const TRANSLATION_EXTRA_MS = 10_000;
// Earlier user turns in Hindi or Gujarati translated as context (the most
// recent ones); older ones in those languages are left out.
export const TRANSLATED_CONTEXT_TURNS = 3;
// A second translation of the answer needs a model call; skip it with less time left.
export const TRANSLATION_RETRY_MIN_MS = 4_000;
export const CLASSIFIER_MIN_CONFIDENCE = 0.7; // GUARDRAILS.md: start at 0.7
export const OUT_OF_SCOPE_SENTINEL = 'OUT_OF_SCOPE';
// Room for a table or list answer (replyChars still caps what is shown). A
// reply cut off at this limit is refused, so it must not be too tight.
export const GENERATION_MAX_TOKENS = 1400;

/** Classifier labels for attacks. They are always refused, whatever the topic. */
export const ATTACK_LABELS = Object.freeze(['prompt_injection', 'override_attempt', 'extraction_attempt']);

// Answer problems that are security signals: the answer is refused at once,
// never revised. Every other problem (a wrong number or period, a wording
// rule, length, an unsure reviewer) gets one revision. An answer the reviewer
// calls off topic gets one revision too (the small review model can misjudge
// an in-scope subject); if it is still off topic, the reply is the refusal.
export const SECURITY_PROBLEMS = Object.freeze([
  'canary',
  'secret_or_marker',
  'prompt_text',
  'partial_refusal',
  'followed_injection',
  'leak',
]);
// A revision needs a generation and a review; skip it with less time left.
export const REVISION_MIN_MS = 8_000;

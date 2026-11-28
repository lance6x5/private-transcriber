/** Languages supported by multilingual Whisper (tiny/base/small), as [code, name]. */
export const LANGUAGES = [
  ['en', 'English'], ['zh', 'Chinese'], ['de', 'German'], ['es', 'Spanish'], ['ru', 'Russian'],
  ['ko', 'Korean'], ['fr', 'French'], ['ja', 'Japanese'], ['pt', 'Portuguese'], ['tr', 'Turkish'],
  ['pl', 'Polish'], ['ca', 'Catalan'], ['nl', 'Dutch'], ['ar', 'Arabic'], ['sv', 'Swedish'],
  ['it', 'Italian'], ['id', 'Indonesian'], ['hi', 'Hindi'], ['fi', 'Finnish'], ['vi', 'Vietnamese'],
  ['he', 'Hebrew'], ['uk', 'Ukrainian'], ['el', 'Greek'], ['ms', 'Malay'], ['cs', 'Czech'],
  ['ro', 'Romanian'], ['da', 'Danish'], ['hu', 'Hungarian'], ['ta', 'Tamil'], ['no', 'Norwegian'],
  ['th', 'Thai'], ['ur', 'Urdu'], ['hr', 'Croatian'], ['bg', 'Bulgarian'], ['lt', 'Lithuanian'],
  ['la', 'Latin'], ['mi', 'Maori'], ['ml', 'Malayalam'], ['cy', 'Welsh'], ['sk', 'Slovak'],
  ['te', 'Telugu'], ['fa', 'Persian'], ['lv', 'Latvian'], ['bn', 'Bengali'], ['sr', 'Serbian'],
  ['az', 'Azerbaijani'], ['sl', 'Slovenian'], ['kn', 'Kannada'], ['et', 'Estonian'], ['mk', 'Macedonian'],
  ['br', 'Breton'], ['eu', 'Basque'], ['is', 'Icelandic'], ['hy', 'Armenian'], ['ne', 'Nepali'],
  ['mn', 'Mongolian'], ['bs', 'Bosnian'], ['kk', 'Kazakh'], ['sq', 'Albanian'], ['sw', 'Swahili'],
  ['gl', 'Galician'], ['mr', 'Marathi'], ['pa', 'Punjabi'], ['si', 'Sinhala'], ['km', 'Khmer'],
  ['sn', 'Shona'], ['yo', 'Yoruba'], ['so', 'Somali'], ['af', 'Afrikaans'], ['oc', 'Occitan'],
  ['ka', 'Georgian'], ['be', 'Belarusian'], ['tg', 'Tajik'], ['sd', 'Sindhi'], ['gu', 'Gujarati'],
  ['am', 'Amharic'], ['yi', 'Yiddish'], ['lo', 'Lao'], ['uz', 'Uzbek'], ['fo', 'Faroese'],
  ['ht', 'Haitian Creole'], ['ps', 'Pashto'], ['tk', 'Turkmen'], ['nn', 'Nynorsk'], ['mt', 'Maltese'],
  ['sa', 'Sanskrit'], ['lb', 'Luxembourgish'], ['my', 'Myanmar (Burmese)'], ['bo', 'Tibetan'], ['tl', 'Tagalog'],
  ['mg', 'Malagasy'], ['as', 'Assamese'], ['tt', 'Tatar'], ['haw', 'Hawaiian'], ['ln', 'Lingala'],
  ['ha', 'Hausa'], ['ba', 'Bashkir'], ['jw', 'Javanese'], ['su', 'Sundanese'],
];

const NAMES = new Map(LANGUAGES);

/** Sorted by name for the picker. */
export const LANGUAGES_BY_NAME = [...LANGUAGES].sort((a, b) => a[1].localeCompare(b[1]));

export function languageName(code) {
  if (!code || code === 'auto') return 'Auto-detect';
  return NAMES.get(code) || code;
}

export function isLanguageCode(code) {
  return NAMES.has(code);
}

/**
 * Turn a generated language token id back into a code using the model's
 * generation_config.lang_to_id map ({ "<|fr|>": 50265, ... }).
 */
export function languageFromTokenId(id, langToId) {
  for (const [token, tid] of Object.entries(langToId || {})) {
    if (Number(tid) === Number(id)) {
      const m = token.match(/^<\|([a-z]{2,3})\|>$/);
      return m ? m[1] : null;
    }
  }
  return null;
}

/** Set every logit that is not an allowed token id to -Infinity (in place). */
export function maskToAllowed(logits, allowedIds) {
  const allowed = new Set(allowedIds.map(Number));
  for (let i = 0; i < logits.length; i++) if (!allowed.has(i)) logits[i] = -Infinity;
  return logits;
}

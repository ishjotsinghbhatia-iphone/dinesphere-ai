import type { SupportedLanguage } from "@/types/domain";

export type LanguageMode = "auto" | SupportedLanguage;

export const LANGUAGE_LABELS: Record<LanguageMode, string> = {
  auto: "Auto",
  en: "English",
  hi: "हिंदी",
  hinglish: "Hinglish",
  pa: "ਪੰਜਾਬੀ",
};

const GURMUKHI_REGEX = /[\u0A00-\u0A7F]/;
const DEVANAGARI_REGEX = /[\u0900-\u097F]/;

const PUNJABI_ROMAN_WORDS = new Set([
  "veere",
  "veerji",
  "paji",
  "paaji",
  "daso",
  "dasso",
  "mainu",
  "menu",
  "tusi",
  "tussi",
  "vadhiya",
  "vadiya",
  "chahida",
  "chahidi",
  "chahide",
  "khana",
  "masaledar",
  "hor",
  "kujh",
  "kuj",
  "bohot",
  "badiya",
  "changa",
  "mitthe",
  "peen",
  "lyi",
  "lai",
  "vich",
]);

const HINGLISH_WORDS = new Set([
  "bhai",
  "bhaiya",
  "yaar",
  "kuch",
  "batao",
  "bata",
  "karo",
  "kar",
  "chahiye",
  "chahie",
  "khana",
  "khane",
  "teekha",
  "tikha",
  "chatpata",
  "meetha",
  "mitha",
  "sasta",
  "andar",
  "mein",
  "me",
  "hai",
  "hain",
  "aur",
  "wala",
  "wali",
  "badiya",
  "accha",
  "acha",
  "peene",
  "ke",
  "liye",
  "kam",
  "se",
  "mujhe",
  "mera",
  "hum",
  "dosto",
]);

/**
 * Automatically detects English, Hindi (Devanagari), Hinglish, or Punjabi (Gurmukhi / Romanized).
 */
export function detectCustomerLanguage(
  text: string,
  preferredMode: LanguageMode = "auto"
): SupportedLanguage {
  if (preferredMode !== "auto") {
    return preferredMode;
  }

  const trimmed = text.trim();
  if (!trimmed) return "en";

  if (GURMUKHI_REGEX.test(trimmed)) return "pa";
  if (DEVANAGARI_REGEX.test(trimmed)) return "hi";

  const tokens = trimmed
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  let punjabiHits = 0;
  let hinglishHits = 0;

  for (const token of tokens) {
    if (PUNJABI_ROMAN_WORDS.has(token) && token !== "menu") punjabiHits++;
    if (HINGLISH_WORDS.has(token)) hinglishHits++;
  }

  if (punjabiHits >= 2 || (punjabiHits >= 1 && /\b(veere|paaji|paji|daso|mainu|vadhiya|vadiya|chahida|kujh)\b/i.test(trimmed))) {
    return "pa";
  }

  if (hinglishHits >= 2 || /\b(bhai|yaar|batao|chahiye|teekha|chatpata|kuch)\b/i.test(trimmed)) {
    return "hinglish";
  }

  return "en";
}

export const ALLERGEN_DISCLAIMER: Record<SupportedLanguage, string> = {
  en: "Allergen note: Recommendations are filtered using our verified menu records. However, dishes are prepared in a shared kitchen handling dairy, gluten, nuts, soy, egg, and sesame—please confirm severe allergies with our staff.",
  hi: "एलर्जी सूचना: ये सुझाव हमारे सत्यापित मेनू रिकॉर्ड के आधार पर फ़िल्टर किए गए हैं। हालांकि, हमारा किचन डेयरी, ग्लूटेन, नट्स, सोया और अंडे का उपयोग करता है—गंभीर एलर्जी होने पर कृपया स्टाफ को ज़रूर बताएं।",
  hinglish:
    "Allergen note: Yeh suggestions verified menu data ke hisaab se filter kiye gaye hain. Par hamara shared kitchen dairy, gluten, nuts, soy aur egg handle karta hai—severe allergy ho toh staff ko zaroor batayein.",
  pa: "ਐਲਰਜੀ ਸੂਚਨਾ: ਇਹ ਸੁਝਾਅ ਸਾਡੇ ਤਸਦੀਕਸ਼ੁਦਾ ਮੇਨੂ ਡੇਟਾ ਦੇ ਆਧਾਰ 'ਤੇ ਫਿਲਟਰ ਕੀਤੇ ਗਏ ਹਨ। ਪਰ ਸਾਡੀ ਸਾਂਝੀ ਰਸੋਈ ਵਿੱਚ ਡੇਅਰੀ, ਗਲੂਟਨ, ਨਟਸ, ਸੋਇਆ ਅਤੇ ਅੰਡੇ ਵਰਤੇ ਜਾਂਦੇ ਹਨ—ਗੰਭੀਰ ਐਲਰਜੀ ਲਈ ਕਿਰਪਾ ਕਰਕੇ ਸਟਾਫ ਨੂੰ ਜ਼ਰੂਰ ਦੱਸੋ।",
};

export const STARTER_PROMPTS: Record<SupportedLanguage, string[]> = {
  en: [
    "Place a cold coffee order for me",
    "Suggest something spicy under ₹250",
    "Best veg combo for 2 people",
    "Dairy-free & nut-free options",
  ],
  hi: [
    "मेरे लिए एक कोल्ड कॉफी ऑर्डर कर दो",
    "मुझे ₹200 के अंदर कुछ अच्छा खाने के लिए बताओ।",
    "दो लोगों के लिए बढ़िया कॉम्बो बताओ",
    "सबसे पॉपुलर डिश कौन सी है?",
  ],
  hinglish: [
    "Bhai ek cold coffee order kar do",
    "Bhai kuch spicy suggest karo under 200",
    "Cold coffee ke saath kya best lagega?",
    "Veg high-protein options batao",
  ],
  pa: [
    "ਮੇਰੇ ਲਈ ਇੱਕ ਕੋਲਡ ਕੌਫੀ ਆਰਡਰ ਕਰੋ",
    "ਮੈਨੂੰ ਕੁਝ ਵਧੀਆ ਤੇ ਮਸਾਲੇਦਾਰ ਖਾਣਾ ਦੱਸੋ।",
    "₹250 ਤੋਂ ਘੱਟ ਵਿੱਚ ਕੁਝ ਵਧੀਆ ਵੇਜ ਦੱਸੋ",
    "ਚਾਹ ਜਾਂ ਕੌਫੀ ਨਾਲ ਕੀ ਵਧੀਆ ਲੱਗੇਗਾ?",
  ],
};

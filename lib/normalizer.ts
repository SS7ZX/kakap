export interface NormalizationResult {
  rawTranscript: string;
  normalizedText: string;
  ambiguities: string[];
}

const UNIT_WORDS: Record<string, number> = {
  nol: 0,
  satu: 1,
  se: 1,
  dua: 2,
  tiga: 3,
  empat: 4,
  lima: 5,
  enam: 6,
  tujuh: 7,
  delapan: 8,
  sembilan: 9,
  sepuluh: 10,
  sebelas: 11,
};

export const MARKET_SLANG_CURRENCY: Readonly<Record<string, number>> = {
  cepek: 100,
  gopek: 500,
  goceng: 5000,
  ceban: 10000,
  gocap: 50000,
};

export function extractMarketSlangAmounts(text: string): number[] {
  const words = text.match(/\b(?:cepek|gopek|goceng|ceban|gocap|seceng)\b/gi);
  return words?.map((word) => MARKET_SLANG_CURRENCY[word.toLowerCase()]) ?? [];
}

const FILLERS = /\b(eh|ehm|emm|anu|gitu|dong|deh|sih|nih|ya|kan|tadi)\b/gi;

function parseIndonesianNumberPhrase(phrase: string): number | null {
  const clean = phrase.trim().toLowerCase();
  if (!clean) return null;
  if (/^\d+$/.test(clean)) return parseInt(clean, 10);
  if (MARKET_SLANG_CURRENCY[clean] !== undefined) {
    return MARKET_SLANG_CURRENCY[clean];
  }

  let total = 0;
  let current = 0;
  const tokens = clean.split(/\s+/);
  let matchedAny = false;

  for (const token of tokens) {
    if (token === "seratus") {
      current += 100;
      matchedAny = true;
    } else if (token === "seribu") {
      total += (current || 1) * 1000;
      current = 0;
      matchedAny = true;
    } else if (token === "sejuta") {
      total += (current || 1) * 1000000;
      current = 0;
      matchedAny = true;
    } else if (token === "belas") {
      current = (current || 1) + 10;
      matchedAny = true;
    } else if (token === "puluh") {
      current = (current || 1) * 10;
      matchedAny = true;
    } else if (token === "ratus") {
      current = (current || 1) * 100;
      matchedAny = true;
    } else if (token === "ribu") {
      total += (current || 1) * 1000;
      current = 0;
      matchedAny = true;
    } else if (token === "juta") {
      total += (current || 1) * 1000000;
      current = 0;
      matchedAny = true;
    } else if (token === "setengah") {
      current += 0.5;
      matchedAny = true;
    } else if (token === "seperempat") {
      current += 0.25;
      matchedAny = true;
    } else if (token === "perempat") {
      current = current > 0 ? current * 0.25 : 0.25;
      matchedAny = true;
    } else if (UNIT_WORDS[token] !== undefined) {
      current += UNIT_WORDS[token];
      matchedAny = true;
    } else if (/^\d+$/.test(token)) {
      current += parseInt(token, 10);
      matchedAny = true;
    } else {
      return null;
    }
  }

  return matchedAny ? total + current : null;
}

export function normalizeUtterance(rawTranscript: string): NormalizationResult {
  const ambiguities: string[] = [];
  let text = rawTranscript.trim().toLowerCase();

  const ambiguousMatches = text.match(
    /\b(sepuluh|dua puluh|lima puluh|seratus)\s+ribuan\b/gi
  );
  if (ambiguousMatches) {
    ambiguities.push(...ambiguousMatches);
  }

  text = text.replace(FILLERS, " ").replace(/\s+/g, " ").trim();

  for (const [slang, num] of Object.entries(MARKET_SLANG_CURRENCY)) {
    const regex = new RegExp(`\\b${slang}\\b`, "gi");
    text = text.replace(regex, String(num));
  }

  const numWordPattern =
    /\b((?:nol|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|sebelas|seratus|seribu|sejuta|belas|puluh|ratus|ribu|juta|setengah|seperempat|perempat|\d+)(?:\s+(?:nol|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|sebelas|seratus|seribu|sejuta|belas|puluh|ratus|ribu|juta|setengah|seperempat|perempat|\d+))*)\b/gi;

  text = text.replace(numWordPattern, (match) => {
    const parsed = parseIndonesianNumberPhrase(match);
    return parsed !== null ? String(parsed) : match;
  });

  text = text.replace(/\b(\d+)\s*(?:rb|ribu|k)\b/gi, (_, num) =>
    String(parseInt(num, 10) * 1000)
  );

  return {
    rawTranscript,
    normalizedText: text.replace(/\s+/g, " ").trim(),
    ambiguities,
  };
}
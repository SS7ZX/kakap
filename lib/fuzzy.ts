export function levenshtein(a: string, b: string): number {
  const s1 = a.toLowerCase().trim();
  const s2 = b.toLowerCase().trim();
  if (s1 === s2) return 0;
  if (!s1.length) return s2.length;
  if (!s2.length) return s1.length;

  const dp: number[][] = Array.from({ length: s1.length + 1 }, () =>
    Array(s2.length + 1).fill(0)
  );

  for (let i = 0; i <= s1.length; i++) dp[i][0] = i;
  for (let j = 0; j <= s2.length; j++) dp[0][j] = j;

  for (let i = 1; i <= s1.length; i++) {
    for (let j = 1; j <= s2.length; j++) {
      const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[s1.length][s2.length];
}

export function similarityScore(query: string, target: string): number {
  const q = query.toLowerCase().trim();
  const t = target.toLowerCase().trim();
  if (!q || !t) return 0;
  if (q === t) return 1;
  if (t.includes(q) || q.includes(t)) return 0.88;
  const maxLen = Math.max(q.length, t.length);
  return 1 - levenshtein(q, t) / maxLen;
}

export interface CatalogCandidate {
  _id: string;
  name: string;
  aliases: string[];
  price: number;
  cost: number;
  stock: number;
  unit: string;
}

export function matchProductInCatalog(
  spokenName: string,
  catalog: CatalogCandidate[]
): { match: CatalogCandidate | null; score: number } {
  let bestMatch: CatalogCandidate | null = null;
  let bestScore = 0;

  for (const product of catalog) {
    const namesToCheck = [product.name, ...(product.aliases || [])];
    for (const candidateName of namesToCheck) {
      const score = similarityScore(spokenName, candidateName);
      if (score > bestScore) {
        bestScore = score;
        bestMatch = product;
      }
    }
  }

  return bestScore >= 0.62
    ? { match: bestMatch, score: bestScore }
    : { match: null, score: bestScore };
}

export interface CustomerCandidate {
  _id: string;
  name: string;
}

export function matchCustomerCandidates(
  spokenCustomer: string,
  customers: CustomerCandidate[]
): CustomerCandidate[] {
  const scored = customers
    .map((c) => ({
      customer: c,
      score: similarityScore(spokenCustomer, c.name),
    }))
    .filter((entry) => entry.score >= 0.6)
    .sort((a, b) => b.score - a.score);

  return scored.map((s) => s.customer);
}
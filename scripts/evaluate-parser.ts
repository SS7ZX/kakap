import fs from "node:fs";
import path from "node:path";
import { normalizeUtterance } from "../lib/normalizer";
import { parseWithRules } from "../lib/parser";

interface Fixture {
  utterance: string;
  intent: string;
}

const catalog = [
  { _id: "1", name: "Nasi Goreng", aliases: ["nasgor", "nasi goreng biasa"], price: 15000, cost: 9000, stock: 28, unit: "porsi" },
  { _id: "2", name: "Mie Goreng", aliases: ["mie", "indomie goreng"], price: 12000, cost: 7000, stock: 24, unit: "porsi" },
  { _id: "3", name: "Ayam Goreng", aliases: ["ayam", "ayam potong"], price: 14000, cost: 8500, stock: 4, unit: "potong" },
  { _id: "4", name: "Es Teh", aliases: ["es teh manis", "teh es"], price: 5000, cost: 1500, stock: 50, unit: "gelas" },
  { _id: "5", name: "Kopi Hitam", aliases: ["kopi", "kopi panas"], price: 5000, cost: 2000, stock: 35, unit: "gelas" },
  { _id: "6", name: "Gorengan", aliases: ["bakwan", "tempe goreng", "tahu isi"], price: 2000, cost: 1000, stock: 45, unit: "pcs" },
  { _id: "7", name: "Air Mineral", aliases: ["aqua", "air putih botol"], price: 4000, cost: 2500, stock: 30, unit: "botol" },
  { _id: "8", name: "Telur Ayam", aliases: ["telur", "telor"], price: 28000, cost: 25000, stock: 3, unit: "kg" },
  { _id: "9", name: "Beras", aliases: ["beras pulen"], price: 15000, cost: 13000, stock: 20, unit: "kg" },
  { _id: "10", name: "Minyak Goreng", aliases: ["minyak", "minyak sayur"], price: 18000, cost: 15500, stock: 12, unit: "liter" },
];

const customers = [
  { _id: "p1", name: "Pak Budi" },
  { _id: "p2", name: "Bu Rina" },
  { _id: "p3", name: "Mas Dimas" },
  { _id: "p4", name: "Bu Ratna" },
  { _id: "p5", name: "Pak Hendra" },
  { _id: "p6", name: "Mbak Sinta" },
  { _id: "p7", name: "Pak Slamet" },
  { _id: "p8", name: "Bu Wati" },
];

const fixturePath = path.join(process.cwd(), "tests", "fixtures", "utterances.json");
const blindPath = path.join(process.cwd(), "tests", "fixtures", "blind-utterances.json");
const fixtures = JSON.parse(fs.readFileSync(fixturePath, "utf8")) as Fixture[];
const blindFixtures = JSON.parse(fs.readFileSync(blindPath, "utf8")) as Fixture[];

const mismatches: Array<{ utterance: string; expected: string; actual: string }> = [];
const counts: Record<string, { correct: number; total: number }> = {};

for (const fixture of fixtures) {
  const normalized = normalizeUtterance(fixture.utterance).normalizedText;
  const parsed = parseWithRules(normalized, catalog, customers);
  counts[fixture.intent] ||= { correct: 0, total: 0 };
  counts[fixture.intent].total += 1;
  if (parsed.intent === fixture.intent) {
    counts[fixture.intent].correct += 1;
  } else {
    mismatches.push({
      utterance: fixture.utterance,
      expected: fixture.intent,
      actual: parsed.intent,
    });
  }
}

const correct = fixtures.length - mismatches.length;
console.log(JSON.stringify({
  parser: "rule_fallback",
  total: fixtures.length,
  correct,
  accuracy: Number((correct / fixtures.length * 100).toFixed(1)),
  counts,
  mismatches,
  blind: (() => {
    const blindMismatches: Array<{ utterance: string; expected: string; actual: string }> = [];
    for (const fixture of blindFixtures) {
      const normalized = normalizeUtterance(fixture.utterance).normalizedText;
      const parsed = parseWithRules(normalized, catalog, customers);
      if (parsed.intent !== fixture.intent) {
        blindMismatches.push({ utterance: fixture.utterance, expected: fixture.intent, actual: parsed.intent });
      }
    }
    return {
      total: blindFixtures.length,
      correct: blindFixtures.length - blindMismatches.length,
      mismatches: blindMismatches,
    };
  })(),
}, null, 2));

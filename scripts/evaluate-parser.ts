import fs from "node:fs";
import path from "node:path";
import { normalizeUtterance } from "../lib/normalizer";
import { parseWithRules } from "../lib/parser";

interface Fixture {
  utterance: string;
  intent: string;
}

interface EntityFixture extends Fixture {
  items: Array<{ name: string; qty: number }>;
  amount: number | null;
  paidAmount: number | null;
  customer: string | null;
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
const entityPath = path.join(process.cwd(), "tests", "fixtures", "entity-utterances.json");
const fixtures = JSON.parse(fs.readFileSync(fixturePath, "utf8")) as Fixture[];
const blindFixtures = JSON.parse(fs.readFileSync(blindPath, "utf8")) as Fixture[];
const entityFixtures = JSON.parse(fs.readFileSync(entityPath, "utf8")) as EntityFixture[];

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
const entityMetrics = {
  products: { correct: 0, total: entityFixtures.length },
  quantities: { correct: 0, total: entityFixtures.length },
  amounts: { correct: 0, total: entityFixtures.length },
  customers: { correct: 0, total: entityFixtures.length },
};
const entityMismatches: Array<{
  utterance: string;
  field: string;
  expected: unknown;
  actual: unknown;
}> = [];

function sortedProducts(items: Array<{ name: string; qty: number }>) {
  return items
    .map((item) => item.name.toLowerCase())
    .sort((a, b) => a.localeCompare(b));
}

function sortedQuantities(items: Array<{ name: string; qty: number }>) {
  return items
    .map((item) => ({ name: item.name.toLowerCase(), qty: item.qty }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

for (const fixture of entityFixtures) {
  const normalized = normalizeUtterance(fixture.utterance).normalizedText;
  const parsed = parseWithRules(
    normalized,
    catalog,
    customers,
    fixture.utterance
  );
  const actualProducts = sortedProducts(parsed.items);
  const expectedProducts = sortedProducts(fixture.items);
  const actualQuantities = sortedQuantities(parsed.items);
  const expectedQuantities = sortedQuantities(fixture.items);
  const actualAmounts = { amount: parsed.amount, paidAmount: parsed.paid_amount };
  const expectedAmounts = {
    amount: fixture.amount,
    paidAmount: fixture.paidAmount,
  };
  const actualCustomer = parsed.customer_name?.toLowerCase() ?? null;
  const expectedCustomer = fixture.customer?.toLowerCase() ?? null;
  const checks = [
    ["products", expectedProducts, actualProducts],
    ["quantities", expectedQuantities, actualQuantities],
    ["amounts", expectedAmounts, actualAmounts],
    ["customers", expectedCustomer, actualCustomer],
  ] as const;

  for (const [field, expected, actual] of checks) {
    if (JSON.stringify(expected) === JSON.stringify(actual)) {
      entityMetrics[field].correct += 1;
    } else {
      entityMismatches.push({
        utterance: fixture.utterance,
        field,
        expected,
        actual,
      });
    }
  }
}

console.log(JSON.stringify({
  parser: "rule_fallback",
  total: fixtures.length,
  correct,
  accuracy: Number((correct / fixtures.length * 100).toFixed(1)),
  counts,
  mismatches,
  entityMetrics: {
    cases: entityFixtures.length,
    accuracy: Object.fromEntries(
      Object.entries(entityMetrics).map(([field, metric]) => [
        field,
        {
          ...metric,
          accuracy: Number((metric.correct / metric.total * 100).toFixed(1)),
        },
      ])
    ),
    mismatches: entityMismatches,
  },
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

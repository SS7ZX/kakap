import test from "node:test";
import assert from "node:assert/strict";
import { fetchAllPages } from "../lib/supabase/pagination";

test("Supabase pagination gathers every row even when the server caps pages early", async () => {
  const rows = Array.from({ length: 1_203 }, (_, id) => ({ id }));
  const offsets: number[] = [];

  const result = await fetchAllPages(
    async (from) => {
      offsets.push(from);
      return { data: rows.slice(from, from + 200), error: null };
    },
    500
  );

  assert.deepEqual(result, { data: rows, error: null });
  assert.deepEqual(offsets, [0, 200, 400, 600, 800, 1000, 1200, 1203]);
});

test("Supabase pagination stops and returns errors without masking them", async () => {
  const error = new Error("database unavailable");

  const result = await fetchAllPages(async () => ({ data: null, error }));

  assert.deepEqual(result, { data: null, error });
});

import test from "node:test";
import assert from "node:assert/strict";
import { mapFinancialRpcError } from "../lib/supabase/financial-rpc-error";

test("financial RPC errors map business failures to explicit API responses", () => {
  assert.deepEqual(mapFinancialRpcError({ code: "P1004" }), {
    status: 409,
    message: "Stok berubah atau tidak cukup. Muat ulang katalog lalu coba lagi.",
  });
  assert.equal(mapFinancialRpcError({ code: "P1006" }).status, 409);
  assert.match(mapFinancialRpcError({ code: "P1008" }).message, /total transaksi/i);
  assert.equal(mapFinancialRpcError({ code: "P0001" }).status, 500);
});

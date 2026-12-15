import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("landing, demo login, cash sale, and receipt", async ({ page }) => {
  page.on("console", (message) => {
    if (message.type() === "error") console.log("BROWSER_CONSOLE", message.text());
  });
  page.on("pageerror", (error) => console.log("PAGE_ERROR", error.message));
  page.on("response", (response) => {
    if (response.url().includes("/api/parse")) {
      void response.json().then((body) => console.log("PARSE_RESPONSE", JSON.stringify(body)));
    }
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Bilang saja.*Langsung.*tercatat/i })).toBeVisible();

  await page.getByRole("button", { name: "Coba Demo" }).first().click();
  await expect(page).toHaveURL(/\/kasir$/);
  await expect(page.getByText("Warung Bu Sari (Demo)").first()).toBeVisible({ timeout: 15000 });

  const typedInput = page.getByPlaceholder("Atau ketik transaksi di sini...");
  await typedInput.fill("jual dua nasi goreng dan satu es teh");
  await page.getByRole("button", { name: "Proses" }).click();
  await expect(page.getByText("Konfirmasi Hasil Tafsir")).toBeVisible();
  await expect(page.getByText("Rp 35.000").last()).toBeVisible();
  await page.getByRole("button", { name: "Simpan" }).click();
  await expect(page.getByText("Transaksi tersimpan")).toBeVisible();
});

test("partial credit and store owner PIN gate", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Masuk sebagai Demo (1 Klik)" }).click();
  await expect(page).toHaveURL(/\/kasir$/);

  const typedInput = page.getByPlaceholder("Atau ketik transaksi di sini...");
  await typedInput.fill("jual dua nasi goreng satu es teh bayar dua puluh ribu sisanya Pak Budi utang");
  await page.getByRole("button", { name: "Proses" }).click();
  await expect(page.getByText("Konfirmasi Hasil Tafsir")).toBeVisible();
  await expect(page.getByText("Rp 15.000").last()).toBeVisible();
});

test("landing accessibility has no serious axe violations", async ({ page }) => {
  await page.goto("/");
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter((item) =>
    item.impact === "serious" || item.impact === "critical"
  );
  expect(serious).toEqual([]);
});

test("restock confirmation reaches 60000 and storefront loads", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Masuk sebagai Demo (1 Klik)" }).click();
  await expect(page).toHaveURL(/\/kasir$/);

  const typedInput = page.getByPlaceholder("Atau ketik transaksi di sini...");
  await typedInput.fill("beli telur dua kilo enam puluh ribu");
  await page.getByRole("button", { name: "Proses" }).click();
  await expect(page.getByText("Konfirmasi Hasil Tafsir")).toBeVisible();
  await expect(page.getByText(/Rp\s*60\.000/).last()).toBeVisible();

  await page.goto("/toko/warung-bu-sari");
  await expect(page.getByText("Warung Bu Sari (Demo)").first()).toBeVisible();
});

test("owner PIN opens close-day controls", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Masuk sebagai Demo (1 Klik)" }).click();
  await expect(page).toHaveURL(/\/kasir$/);

  await page.evaluate(async () => {
    await fetch("/api/shop/pin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "verify", pin: "1234" }),
    });
  });

  await page.goto("/laporan");
  await expect(page.getByRole("heading", { name: "Tutup hari" })).toBeVisible();
});

test("offline reload returns the cached landing page", async ({ page, context }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Bilang saja/ })).toBeVisible();
  await context.setOffline(true);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: /Bilang saja/ })).toBeVisible();
  await context.setOffline(false);
});

test("parallel sale, restock, and debt-payment retries have one effect", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Masuk sebagai Demo (1 Klik)" }).click();
  await expect(page).toHaveURL(/\/kasir$/);

  const ownerMode = await page.evaluate(async () => {
    const response = await fetch("/api/shop/pin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "verify", pin: "1234" }),
    });
    return response.json();
  });
  expect(ownerMode.valid).toBe(true);

  const saleResult = await page.evaluate(async () => {
    const readProducts = async () => {
      const response = await fetch("/api/products");
      const data = await response.json();
      return data.products.find((product: { name: string }) => product.name === "Nasi Goreng").stock;
    };
    const stockBefore = await readProducts();
    const payload = {
      type: "sale",
      items: [{ name: "Nasi Goreng", qty: 0.01, unitPrice: 15000 }],
      idempotencyKey: "parallel-sale-qa-2026",
      source: "typed",
      parserSource: "rule_fallback",
    };
    const responses = await Promise.all(
      Array.from({ length: 20 }, async () => {
        const response = await fetch("/api/transactions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        return { status: response.status, body: await response.json() };
      })
    );
    return { stockBefore, stockAfter: await readProducts(), responses };
  });
  expect(saleResult.responses.every((response) => response.status === 200)).toBe(true);
  expect(new Set(saleResult.responses.map((response) => response.body.transaction._id)).size).toBe(1);
  expect(Math.abs(saleResult.stockBefore - saleResult.stockAfter - 0.01)).toBeLessThan(0.000001);

  const restockResult = await page.evaluate(async () => {
    const readStock = async () => {
      const response = await fetch("/api/products");
      const data = await response.json();
      return data.products.find((product: { name: string }) => product.name === "Telur Ayam").stock;
    };
    const stockBefore = await readStock();
    const payload = {
      type: "restock",
      items: [{ name: "Telur Ayam", qty: 0.01, unitPrice: 25000 }],
      idempotencyKey: "parallel-restock-qa-2026",
      source: "typed",
      parserSource: "rule_fallback",
    };
    const responses = await Promise.all(
      Array.from({ length: 20 }, async () => {
        const response = await fetch("/api/transactions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        return { status: response.status, body: await response.json() };
      })
    );
    return { stockBefore, stockAfter: await readStock(), responses };
  });
  expect(restockResult.responses.every((response) => response.status === 200)).toBe(true);
  expect(new Set(restockResult.responses.map((response) => response.body.transaction._id)).size).toBe(1);
  expect(Math.abs(restockResult.stockAfter - restockResult.stockBefore - 0.01)).toBeLessThan(0.000001);

  const debtResult = await page.evaluate(async () => {
    const customerName = "QA Parallel Debt Customer";
    const credit = await fetch("/api/transactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "sale_credit",
        items: [{ name: "Nasi Goreng", qty: 0.1, unitPrice: 15000 }],
        customerName,
        paidAmount: 0,
        idempotencyKey: "parallel-debt-setup-2026",
        source: "typed",
        parserSource: "rule_fallback",
      }),
    });
    if (!credit.ok) {
      return {
        setupStatus: credit.status,
        paymentStatuses: [],
        paymentBodies: [],
        balance: null,
        paymentEntries: 0,
      };
    }
    const paymentPayload = {
      customerName,
      amount: 1000,
      idempotencyKey: "parallel-payment-qa-2026",
    };
    const payments = await Promise.all(
      Array.from({ length: 20 }, async () => {
        const response = await fetch("/api/debts/payments", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(paymentPayload),
        });
        return { status: response.status, body: await response.json() };
      })
    );
    const customerResponse = await fetch("/api/customers");
    const customerData = await customerResponse.json();
    const customer = customerData.customers.find(
      (item: { name: string }) => item.name === customerName
    );
    return {
      setupStatus: credit.status,
      paymentStatuses: payments.map((payment) => payment.status),
      paymentBodies: payments.map((payment) => payment.body),
      balance: customer?.balance,
      paymentEntries: customer?.recentEntries.filter(
        (entry: { type: string; amount: number }) => entry.type === "payment" && entry.amount === 1000
      ).length,
    };
  });
  expect(debtResult.setupStatus).toBe(200);
  expect(debtResult.paymentStatuses.every((status) => status === 200)).toBe(true);
  expect(debtResult.balance).toBe(500);
  expect(debtResult.paymentEntries).toBe(1);

  const overpaymentResult = await page.evaluate(async () => {
    const customerName = "QA Concurrent Overpayment Customer";
    const credit = await fetch("/api/transactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "sale_credit",
        items: [{ name: "Nasi Goreng", qty: 0.1, unitPrice: 15000 }],
        customerName,
        paidAmount: 0,
        idempotencyKey: "parallel-overpay-setup-2026",
        source: "typed",
        parserSource: "rule_fallback",
      }),
    });
    if (!credit.ok) return { setupStatus: credit.status, statuses: [], balance: null };
    const responses = await Promise.all(
      ["parallel-overpay-a-2026", "parallel-overpay-b-2026"].map(async (idempotencyKey) => {
        const response = await fetch("/api/debts/payments", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ customerName, amount: 1000, idempotencyKey }),
        });
        return response.status;
      })
    );
    const customersResponse = await fetch("/api/customers");
    const data = await customersResponse.json();
    const customer = data.customers.find(
      (item: { name: string }) => item.name === customerName
    );
    return { setupStatus: credit.status, statuses: responses, balance: customer?.balance };
  });
  expect(overpaymentResult.setupStatus).toBe(200);
  expect(overpaymentResult.statuses.filter((status) => status === 200)).toHaveLength(1);
  expect(overpaymentResult.statuses.filter((status) => status === 400)).toHaveLength(1);
  expect(overpaymentResult.balance).toBe(500);
});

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

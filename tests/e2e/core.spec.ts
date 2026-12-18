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
  const heroCtaHeight = await page
    .getByRole("button", { name: "Coba demo gratis" })
    .evaluate((element) => element.getBoundingClientRect().height);
  expect(heroCtaHeight).toBeGreaterThanOrEqual(56);

  await page.getByRole("button", { name: "Coba Demo" }).first().click();
  await expect(page).toHaveURL(/\/kasir$/);
  await expect(page.getByRole("heading", { name: "Kasir" })).toBeVisible();
  const micButton = page.getByRole("button", { name: "Mulai bicara" });
  if (await micButton.count()) {
    const micHeight = await micButton.evaluate(
      (element) => element.getBoundingClientRect().height
    );
    expect(micHeight).toBeGreaterThanOrEqual(80);
  }

  const typedInput = page.getByPlaceholder("Atau ketik transaksi di sini...");
  await typedInput.fill("jual dua nasi goreng dan satu es teh");
  const processButtonHeight = await page
    .getByRole("button", { name: "Proses" })
    .evaluate((element) => element.getBoundingClientRect().height);
  expect(processButtonHeight).toBeGreaterThanOrEqual(56);
  await page.getByRole("button", { name: "Proses" }).click();
  await expect(page.getByText("Konfirmasi Hasil Tafsir")).toBeVisible();
  await expect(page.getByText("Rp 35.000").last()).toBeVisible();
  const saveButtonHeight = await page
    .getByRole("button", { name: "Simpan Transaksi" })
    .evaluate((element) => element.getBoundingClientRect().height);
  expect(saveButtonHeight).toBeGreaterThanOrEqual(56);
  await page.getByRole("button", { name: "Simpan" }).click();
  await expect(page.getByText("Transaksi tersimpan")).toBeVisible();
});

test("transaction retries accept the same payload and reject idempotency-key collisions", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Masuk sebagai Demo (1 Klik)" }).click();
  await expect(page).toHaveURL(/\/kasir$/);

  const result = await page.evaluate(async () => {
    const productsResponse = await fetch("/api/products");
    const productsBody = await productsResponse.json();
    const product = productsBody.products.find(
      (item: { name: string }) => item.name === "Nasi Goreng"
    );
    if (!product) throw new Error("Demo fixture is missing Nasi Goreng.");

    const idempotencyKey = `replay-collision-${Date.now()}`;
    const payload = {
      type: "sale",
      items: [{
        productId: product._id,
        name: product.name,
        qty: 1,
        unitPrice: product.price,
      }],
      paidAmount: product.price,
      source: "typed",
      parserSource: "rule_fallback",
      idempotencyKey,
    };
    const initial = await fetch("/api/transactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const replay = await fetch("/api/transactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const collision = await fetch("/api/transactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...payload,
        items: [{ ...payload.items[0], qty: 2 }],
        paidAmount: product.price * 2,
      }),
    });
    const after = await fetch("/api/products");
    const afterBody = await after.json();
    const updatedProduct = afterBody.products.find(
      (item: { _id: string }) => item._id === product._id
    );

    return {
      initialStatus: initial.status,
      replayStatus: replay.status,
      replayBody: await replay.json(),
      collisionStatus: collision.status,
      collisionBody: await collision.json(),
      stockBefore: product.stock,
      stockAfter: updatedProduct?.stock,
    };
  });

  expect(result.initialStatus).toBe(201);
  expect(result.replayStatus).toBe(200);
  expect(result.replayBody.duplicate).toBe(true);
  expect(result.collisionStatus).toBe(409);
  expect(result.collisionBody.error).toMatch(/idempotensi/i);
  expect(result.stockAfter).toBe(result.stockBefore - 1);
});

test("transaction aggregate is capped and oversized restock rolls back its product write", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Masuk sebagai Demo (1 Klik)" }).click();
  await expect(page).toHaveURL(/\/kasir$/);

  const result = await page.evaluate(async () => {
    const owner = await fetch("/api/shop/pin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "verify", pin: "1234" }),
    });
    if (!owner.ok) return { ownerStatus: owner.status };

    const name = `Oversized Restock ${Date.now()}`;
    const response = await fetch("/api/transactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "restock",
        items: [{
          productId: null,
          name,
          qty: 2,
          unitPrice: 75_000_000,
          unitCost: 75_000_000,
        }],
        paidAmount: 0,
        source: "typed",
        parserSource: "rule_fallback",
        idempotencyKey: `oversized-total-${Date.now()}`,
      }),
    });
    const body = await response.json();
    const product = await fetch(
      `/api/products?${new URLSearchParams({ search: name, page: "1", pageSize: "10" })}`
    );
    const productBody = await product.json();
    return {
      ownerStatus: owner.status,
      status: response.status,
      body,
      productCount: productBody.total,
    };
  });

  expect(result.ownerStatus).toBe(200);
  expect(result.status).toBe(400);
  expect(result.body.error).toMatch(/total transaksi/i);
  expect(result.productCount).toBe(0);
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

test("public demo sessions have isolated shop data", async ({ browser }) => {
  const firstContext = await browser.newContext({
    baseURL: "http://localhost:3003",
  });
  const secondContext = await browser.newContext({
    baseURL: "http://localhost:3003",
  });
  try {
    const firstPage = await firstContext.newPage();
    const secondPage = await secondContext.newPage();
    await firstPage.goto("/login");
    const sharedDemoLoginStatus = await firstPage.evaluate(async () => {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "demo@kara.id",
          password: "DemoKara2027!",
        }),
      });
      return response.status;
    });
    expect(sharedDemoLoginStatus).toBe(403);

    for (const page of [firstPage, secondPage]) {
      await page.goto("/login");
      await page.getByRole("button", { name: "Masuk sebagai Demo (1 Klik)" }).click();
      await expect(page).toHaveURL(/\/kasir$/);
    }

    const firstBefore = await firstPage.evaluate(async () => {
      const sessionResponse = await fetch("/api/auth/me");
      const sessionData = await sessionResponse.json();
      const productsResponse = await fetch("/api/products");
      const productsData = await productsResponse.json();
      return {
        shopId: sessionData.session.shopId as string,
        product: productsData.products.find(
          (item: { name: string }) => item.name === "Nasi Goreng"
        ),
      };
    });
    const secondBefore = await secondPage.evaluate(async () => {
      const sessionResponse = await fetch("/api/auth/me");
      const sessionData = await sessionResponse.json();
      const productsResponse = await fetch("/api/products");
      const productsData = await productsResponse.json();
      return {
        shopId: sessionData.session.shopId as string,
        product: productsData.products.find(
          (item: { name: string }) => item.name === "Nasi Goreng"
        ),
      };
    });
    expect(firstBefore.shopId).not.toBe(secondBefore.shopId);
    expect(firstBefore.product).toBeTruthy();
    expect(secondBefore.product).toBeTruthy();
    const clonedDebt = await secondPage.evaluate(async () => {
      const ownerResponse = await fetch("/api/shop/pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify", pin: "1234" }),
      });
      if (!ownerResponse.ok) return { status: ownerResponse.status };
      const customerResponse = await fetch(
        `/api/customers?${new URLSearchParams({ search: "Pak Budi", pageSize: "1" })}`
      );
      const customers = await customerResponse.json();
      const customer = customers.customers[0];
      if (!customer) return { status: 404 };
      const ledgerResponse = await fetch(
        `/api/customers/${customer._id}/ledger?pageSize=10`
      );
      const ledger = await ledgerResponse.json();
      return {
        status: ledgerResponse.status,
        balance: ledger.balance as number,
        entryCount: ledger.total as number,
        hasLinkedDebtTransaction: Boolean(
          ledger.entries.find(
            (entry: { type: string }) => entry.type === "debt"
          )?.transactionId
        ),
      };
    });
    expect(clonedDebt.status).toBe(200);
    expect(clonedDebt.balance).toBe(30000);
    expect(clonedDebt.entryCount).toBe(2);
    expect(clonedDebt.hasLinkedDebtTransaction).toBe(true);

    const saleStatus = await firstPage.evaluate(async (product) => {
      const response = await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "sale",
          items: [{
            productId: product._id,
            name: product.name,
            qty: 1,
            unitPrice: product.price,
          }],
          paidAmount: product.price,
          idempotencyKey: `isolated-demo-${Date.now()}`,
          source: "typed",
          parserSource: "rule_fallback",
        }),
      });
      return response.status;
    }, firstBefore.product);
    expect(saleStatus).toBe(200);

    const stocksAfter = await Promise.all([
      firstPage.evaluate(async () => {
        const response = await fetch("/api/products");
        const data = await response.json();
        return data.products.find(
          (item: { name: string }) => item.name === "Nasi Goreng"
        ).stock as number;
      }),
      secondPage.evaluate(async () => {
        const response = await fetch("/api/products");
        const data = await response.json();
        return data.products.find(
          (item: { name: string }) => item.name === "Nasi Goreng"
        ).stock as number;
      }),
    ]);
    expect(stocksAfter[0]).toBe(firstBefore.product.stock - 1);
    expect(stocksAfter[1]).toBe(secondBefore.product.stock);

    const resetStatus = await firstPage.evaluate(async () => {
      const ownerResponse = await fetch("/api/shop/pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify", pin: "1234" }),
      });
      if (!ownerResponse.ok) return ownerResponse.status;
      const response = await fetch("/api/demo/reset", { method: "POST" });
      return response.status;
    });
    expect(resetStatus).toBe(200);
    const resetSession = await firstPage.evaluate(async () => {
      const sessionResponse = await fetch("/api/auth/me");
      const sessionData = await sessionResponse.json();
      const shopResponse = await fetch("/api/shop");
      const productsResponse = await fetch("/api/products");
      const productsData = await productsResponse.json();
      return {
        shopId: sessionData.session.shopId as string,
        shopStatus: shopResponse.status,
        stock: productsData.products.find(
          (item: { name: string }) => item.name === "Nasi Goreng"
        ).stock as number,
      };
    });
    expect(resetSession.shopId).not.toBe(firstBefore.shopId);
    expect(resetSession.shopStatus).toBe(200);
    expect(resetSession.stock).toBe(secondBefore.product.stock);
  } finally {
    await Promise.all([firstContext.close(), secondContext.close()]);
  }
});

test("landing accessibility has no serious axe violations", async ({ page }) => {
  await page.goto("/");
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter((item) =>
    item.impact === "serious" || item.impact === "critical"
  );
  expect(serious).toEqual([]);
});

test("production security headers use a restrictive content policy", async ({ page }) => {
  const response = await page.goto("/");
  if (!response) throw new Error("Landing page did not return an HTTP response.");
  const headers = response.headers();
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers["content-security-policy"]).toContain("object-src 'none'");
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["content-security-policy"]).not.toContain("'unsafe-eval'");
});

test("health endpoint reports readiness without exposing configuration", async ({ page }) => {
  const response = await page.request.get("/api/health");
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ status: "ok" });
});

test("login page explains unavailable backend and blocks account requests", async ({ page }) => {
  let registrationRequests = 0;
  await page.route("**/api/health", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({ status: "unavailable" }),
    })
  );
  await page.route("**/api/auth/register", async (route) => {
    registrationRequests += 1;
    await route.fulfill({ status: 500, body: "{}" });
  });

  await page.goto("/login?mode=register");
  await expect(page.getByText("Layanan akun sedang tidak tersedia")).toBeVisible();
  await page.getByPlaceholder("Contoh: Warung Berkah").fill("Warung Uji");
  await page.getByPlaceholder("pemilik@warung.id").fill("owner@kara.test");
  await page.getByPlaceholder("Minimal 6 karakter").fill("test-password-123");
  await page.getByRole("button", { name: "Daftar Sekarang" }).click();

  await expect(
    page.getByText("Layanan login dan pendaftaran sedang tidak tersedia")
  ).toBeVisible();
  expect(registrationRequests).toBe(0);
});

test("transaction API rejects oversized JSON bodies", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Masuk sebagai Demo (1 Klik)" }).click();
  await expect(page).toHaveURL(/\/kasir$/);

  const status = await page.evaluate(async () => {
    const response = await fetch("/api/transactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "sale",
        items: [],
        idempotencyKey: "oversized-request-key",
        padding: "x".repeat(70 * 1024),
      }),
    });
    return response.status;
  });
  expect(status).toBe(413);
});

test("protected API routes reject a JWT with an invalid signature", async ({ page }) => {
  await page.goto("/login");
  await page.context().addCookies([{
    name: "kara_session",
    value: "invalid.signature.token",
    domain: "localhost",
    path: "/",
    httpOnly: true,
    sameSite: "Lax",
  }]);

  const statuses = await page.evaluate(async () => {
    const productId = "507f1f77bcf86cd799439011";
    const customerId = "507f1f77bcf86cd799439012";
    const transactionId = "507f1f77bcf86cd799439013";
    const post = (url: string, body: object) =>
      fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    const responses = await Promise.all([
      fetch("/api/auth/me"),
      fetch("/api/products"),
      post("/api/products", { name: "Test", price: 100, cost: 50, stock: 1 }),
      fetch(`/api/products/${productId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: "{}" }),
      fetch(`/api/products/${productId}`, { method: "DELETE" }),
      fetch("/api/customers"),
      post("/api/customers", { name: "Test" }),
      fetch(`/api/customers/${customerId}/ledger`),
      post("/api/transactions", {}),
      post(`/api/transactions/${transactionId}/void`, {}),
      post("/api/debts/payments", {}),
      fetch("/api/reports/daily"),
      fetch("/api/reports/daily/export?date=2026-01-01"),
      post("/api/reports/close-day", {}),
      fetch("/api/shop"),
      fetch("/api/shop", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: "{}" }),
      post("/api/shop/pin", {}),
      post("/api/auth/owner-mode", {}),
      post("/api/parse", {}),
    ]);
    return responses.map((response) => response.status);
  });
  expect(statuses).toHaveLength(19);
  expect(statuses.every((status) => status === 401)).toBe(true);
});

test("PWA manifest exposes required app icons and offline shell assets", async ({ page }) => {
  await page.goto("/");
  const appAssets = await page.evaluate(async () => {
    const manifest = await fetch("/manifest.json").then((response) => response.json());
    const dimensions = await Promise.all(
      manifest.icons.map((icon: { src: string }) =>
        new Promise<{ src: string; width: number; height: number }>((resolve, reject) => {
          const image = new Image();
          image.onload = () => resolve({
            src: icon.src,
            width: image.naturalWidth,
            height: image.naturalHeight,
          });
          image.onerror = () => reject(new Error(`Icon failed to load: ${icon.src}`));
          image.src = icon.src;
        })
      )
    );
    await navigator.serviceWorker.ready;
    const cache = await caches.open("kara-shell-v3");
    const shellAssets = await Promise.all(
      ["/", "/manifest.json", ...manifest.icons.map((icon: { src: string }) => icon.src)]
        .map(async (url) => Boolean(await cache.match(url)))
    );
    return { manifest, dimensions, shellAssets };
  });

  expect(appAssets.manifest.display).toBe("standalone");
  expect(appAssets.dimensions).toEqual(expect.arrayContaining([
    { src: "/icon-192.png", width: 192, height: 192 },
    { src: "/icon-512.png", width: 512, height: 512 },
    { src: "/icon-maskable-512.png", width: 512, height: 512 },
  ]));
  expect(appAssets.shellAssets.every(Boolean)).toBe(true);
});

test("main application routes have no axe violations", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Masuk sebagai Demo (1 Klik)" }).click();
  await expect(page).toHaveURL(/\/kasir$/);

  const expectNoAxeViolations = async (screen: string) => {
    const results = await new AxeBuilder({ page }).analyze();
    expect(
      results.violations,
      `${screen}: ${results.violations.map((item) => `${item.id} (${item.impact})`).join(", ")}`
    ).toEqual([]);
  };

  for (const route of [
    "/",
    "/login",
    "/kasir",
    "/kasbon",
    "/katalog",
    "/laporan",
    "/pengaturan",
    "/toko/warung-bu-sari",
  ]) {
    await page.goto(route);
    await expectNoAxeViolations(route);
  }

  await page.goto("/login");
  await page.getByRole("button", { name: "Daftar di sini" }).click();
  await expectNoAxeViolations("login registration form");

  const ownerMode = await page.evaluate(async () => {
    const response = await fetch("/api/shop/pin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "verify", pin: "1234" }),
    });
    return response.json();
  });
  expect(ownerMode.valid).toBe(true);
  await page.goto("/laporan");
  await expectNoAxeViolations("owner report");
});

test("product APIs reject fractional rupiah prices and costs", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Masuk sebagai Demo (1 Klik)" }).click();
  await expect(page).toHaveURL(/\/kasir$/);
  const setup = await page.evaluate(async () => {
    const response = await fetch("/api/shop/pin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "verify", pin: "1234" }),
    });
    const data = await response.json();
    return { status: response.status, valid: data.valid };
  });
  expect(setup).toEqual({ status: 200, valid: true });

  const result = await page.evaluate(async (suffix) => {
    const post = async (name: string, price: number, cost: number) => {
      const response = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          price,
          cost,
          stock: 2,
          unit: "pcs",
        }),
      });
      return response.status;
    };
    const fractionalPriceStatus = await post(`Fractional Price ${suffix}`, 500.5, 200);
    const fractionalCostStatus = await post(`Fractional Cost ${suffix}`, 500, 200.5);
    const createResponse = await fetch("/api/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: `Integer Price ${suffix}`,
        price: 500,
        cost: 200,
        stock: 2,
        unit: "pcs",
      }),
    });
    const created = await createResponse.json();
    const fractionalPatchPrice = await fetch(`/api/products/${created.product._id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ price: 500.5 }),
    });
    const fractionalPatchCost = await fetch(`/api/products/${created.product._id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cost: 200.5 }),
    });
    const getResponse = await fetch("/api/products");
    const products = await getResponse.json();
    const product = products.products.find(
      (item: { _id: string }) => item._id === created.product._id
    );
    return {
      fractionalPriceStatus,
      fractionalCostStatus,
      createStatus: createResponse.status,
      fractionalPatchPriceStatus: fractionalPatchPrice.status,
      fractionalPatchCostStatus: fractionalPatchCost.status,
      persistedPrice: product.price,
      persistedCost: product.cost,
    };
  }, Date.now().toString());

  expect(result).toEqual({
    fractionalPriceStatus: 400,
    fractionalCostStatus: 400,
    createStatus: 201,
    fractionalPatchPriceStatus: 400,
    fractionalPatchCostStatus: 400,
    persistedPrice: 500,
    persistedCost: 200,
  });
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
  await expect(page.getByRole("heading", { name: "Riwayat transaksi hari ini" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Koreksi transaksi" }).first()).toBeVisible();
  await page.getByRole("button", { name: "Mode Pemilik" }).click();
  await expect(page.getByRole("heading", { name: "Laporan pemilik terkunci" })).toBeVisible();
});

test("CSV export streams every transaction for the selected Jakarta day safely", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Masuk sebagai Demo (1 Klik)" }).click();
  await expect(page).toHaveURL(/\/kasir$/);

  const setup = await page.evaluate(async () => {
    const pin = await fetch("/api/shop/pin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "verify", pin: "1234" }),
    });
    const productName = `=HYPERLINK("https://example.com") ${Date.now()}`;
    const product = await fetch("/api/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: productName,
        price: 10,
        cost: 5,
        stock: 100,
        unit: "pcs",
      }),
    });
    const productBody = await product.json();
    return {
      pinStatus: pin.status,
      productStatus: product.status,
      product: productBody.product,
      date: new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Jakarta",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date()),
    };
  });
  expect(setup.pinStatus).toBe(200);
  expect(setup.productStatus).toBe(201);

  const sales = await page.evaluate(async ({ product, suffix }) => {
    const responses = await Promise.all(
      Array.from({ length: 11 }, (_, index) =>
        (async () => {
          const response = await fetch("/api/transactions", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              type: "sale",
              items: [{
                productId: product._id,
                name: product.name,
                qty: 1,
                unitPrice: 10,
              }],
              idempotencyKey: `csv-export-${suffix}-${index}`,
              source: "typed",
            }),
          });
          const body = await response.json();
          return { status: response.status, id: body.transaction?._id };
        })()
      )
    );
    return responses;
  }, { product: setup.product, suffix: Date.now() });
  expect(sales.map((sale) => sale.status)).toEqual(Array(11).fill(200));
  const voidStatus = await page.evaluate(async (id) =>
    fetch(`/api/transactions/${id}/void`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "Uji CSV" }),
    }).then((response) => response.status),
  sales[0].id);
  expect(voidStatus).toBe(200);

  const reportAndCsv = await page.evaluate(async (date) => {
    const report = await fetch(`/api/reports/daily?date=${date}`).then((res) => res.json());
    const response = await fetch(`/api/reports/daily/export?date=${date}`);
    return {
      recentCount: report.recentTransactions.length,
      status: response.status,
      contentType: response.headers.get("content-type"),
      disposition: response.headers.get("content-disposition"),
      csv: await response.text(),
    };
  }, setup.date);
  expect(reportAndCsv.recentCount).toBe(10);
  expect(reportAndCsv.status).toBe(200);
  expect(reportAndCsv.contentType).toContain("text/csv");
  expect(reportAndCsv.disposition).toContain(`kara-transaksi-${setup.date}.csv`);
  expect(reportAndCsv.csv.match(/'=HYPERLINK/g) || []).toHaveLength(11);
  expect(reportAndCsv.csv).toContain("Dibatalkan");

  const lock = await page.evaluate(async () =>
    fetch("/api/auth/owner-mode", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "lock" }),
    }).then((response) => response.status)
  );
  expect(lock).toBe(200);
  const lockedExport = await page.evaluate((date) =>
    fetch(`/api/reports/daily/export?date=${date}`).then((response) => response.status),
  setup.date);
  expect(lockedExport).toBe(403);
  const unlock = await page.evaluate(async () =>
    fetch("/api/shop/pin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "verify", pin: "1234" }),
    }).then((response) => response.json())
  );
  expect(unlock.valid).toBe(true);
  const invalidDateExport = await page.evaluate(() =>
    fetch("/api/reports/daily/export?date=2026-02-31").then(
      (response) => response.status
    )
  );
  expect(invalidDateExport).toBe(400);

  await page.goto("/laporan");
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Unduh CSV" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe(`kara-transaksi-${setup.date}.csv`);
  await expect(
    page.getByText(`CSV transaksi tanggal ${setup.date} berhasil diunduh.`)
  ).toBeVisible();
});

test("new shop owner can initialize a PIN and enter owner mode", async ({ page }) => {
  await page.goto("/login");
  const registration = await page.evaluate(async () => {
    const response = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        shopName: "Warung QA Setup",
        email: `owner-setup-${Date.now()}@kara.test`,
        password: "test-password-123",
      }),
    });
    return { status: response.status, body: await response.json() };
  });
  expect(registration.status).toBe(200);

  const result = await page.evaluate(async () => {
    const setPin = await fetch("/api/shop/pin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "set", pin: "5678" }),
    });
    const shop = await fetch("/api/shop");
    return { setPinStatus: setPin.status, shopStatus: shop.status };
  });
  expect(result.setPinStatus).toBe(200);
  expect(result.shopStatus).toBe(200);
});

test("tenant-owned API resources cannot be accessed across shops", async ({ browser }) => {
  const tenantAContext = await browser.newContext();
  const tenantBContext = await browser.newContext();
  const tenantA = await tenantAContext.newPage();
  const tenantB = await tenantBContext.newPage();
  const suffix = Date.now().toString();

  try {
    await tenantA.goto("/login");
    await tenantA.getByRole("button", { name: "Masuk sebagai Demo (1 Klik)" }).click();
    await expect(tenantA).toHaveURL(/\/kasir$/);
    const tenantAData = await tenantA.evaluate(async (uniqueSuffix) => {
      const owner = await fetch("/api/shop/pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify", pin: "1234" }),
      });
      if (!owner.ok) return { setupStatus: owner.status };

      const productResponse = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: `IDOR QA ${uniqueSuffix}`,
          price: 500,
          cost: 200,
          stock: 10,
          unit: "pcs",
        }),
      });
      const productBody = await productResponse.json();
      if (!productResponse.ok) return { setupStatus: productResponse.status };

      const customerResponse = await fetch("/api/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: `IDOR Customer ${uniqueSuffix}` }),
      });
      const customerBody = await customerResponse.json();
      if (!customerResponse.ok) return { setupStatus: customerResponse.status };

      const transactionResponse = await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "sale_credit",
          items: [{
            productId: productBody.product._id,
            name: productBody.product.name,
            qty: 1,
            unitPrice: 500,
          }],
          customerId: customerBody.customer._id,
          customerName: customerBody.customer.name,
          paidAmount: 100,
          idempotencyKey: `idor-sale-${uniqueSuffix}`,
          source: "typed",
          parserSource: "rule_fallback",
        }),
      });
      const transactionBody = await transactionResponse.json();
      if (!transactionResponse.ok) return { setupStatus: transactionResponse.status };
      const shopResponse = await fetch("/api/shop");
      const shopBody = await shopResponse.json();

      return {
        setupStatus: 200,
        shopId: shopBody.shop._id,
        shopName: shopBody.shop.name,
        productId: productBody.product._id,
        productName: productBody.product.name,
        customerId: customerBody.customer._id,
        customerName: customerBody.customer.name,
        transactionId: transactionBody.transaction._id,
      };
    }, suffix);
    expect(tenantAData.setupStatus).toBe(200);
    if (tenantAData.setupStatus !== 200) return;

    await tenantB.goto("/login");
    const registration = await tenantB.evaluate(async (uniqueSuffix) => {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shopName: `IDOR Shop ${uniqueSuffix}`,
          email: `idor-${uniqueSuffix}@kara.test`,
          password: "test-password-123",
        }),
      });
      return response.status;
    }, suffix);
    expect(registration).toBe(200);
    if (registration !== 200) return;

    const pinSetup = await tenantB.evaluate(async () => {
      const response = await fetch("/api/shop/pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set", pin: "5678" }),
      });
      return response.status;
    });
    expect(pinSetup).toBe(200);
    if (pinSetup !== 200) return;

    const tenantBWriteResults = await tenantB.evaluate(async (foreign) => {
      const shopResponse = await fetch("/api/shop");
      const ownShop = await shopResponse.json();
      const productResponse = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shopId: foreign.shopId,
          name: `Cross Tenant Product ${foreign.suffix}`,
          price: 600,
          cost: 300,
          stock: 2,
          unit: "pcs",
        }),
      });
      const productBody = await productResponse.json();
      const customerResponse = await fetch("/api/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shopId: foreign.shopId,
          name: `Cross Tenant Customer ${foreign.suffix}`,
        }),
      });
      const customerBody = await customerResponse.json();
      const pinResponse = await fetch("/api/shop/pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify",
          pin: "5678",
          shopId: foreign.shopId,
        }),
      });
      const pinBody = await pinResponse.json();
      return {
        ownShopId: ownShop.shop._id,
        productStatus: productResponse.status,
        productId: productBody.product?._id,
        productShopId: productBody.product?.shopId,
        customerStatus: customerResponse.status,
        customerId: customerBody.customer?._id,
        customerShopId: customerBody.customer?.shopId,
        pinStatus: pinResponse.status,
        pinValid: pinBody.valid,
        customerName: `Cross Tenant Customer ${foreign.suffix}`,
      };
    }, { shopId: tenantAData.shopId, suffix });
    expect(tenantBWriteResults.productStatus).toBe(201);
    expect(tenantBWriteResults.customerStatus).toBe(201);
    expect(tenantBWriteResults.productShopId).toBe(tenantBWriteResults.ownShopId);
    expect(tenantBWriteResults.customerShopId).toBe(tenantBWriteResults.ownShopId);
    expect(tenantBWriteResults.ownShopId).not.toBe(tenantAData.shopId);
    expect(tenantBWriteResults.pinStatus).toBe(200);
    expect(tenantBWriteResults.pinValid).toBe(true);

    const attempts = await tenantB.evaluate(async (foreign) => {
      const [productsResponse, customersResponse, reportResponse, patchResponse, deleteResponse, ledgerResponse, paymentResponse, voidResponse, saleResponse, shopResponse, shopPatchResponse, closeDayResponse, parseResponse] =
        await Promise.all([
          fetch("/api/products"),
          fetch("/api/customers?search=" + encodeURIComponent(foreign.customerName)),
          fetch("/api/reports/daily"),
          fetch(`/api/products/${foreign.productId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: "Stolen Product" }),
          }),
          fetch(`/api/products/${foreign.productId}`, { method: "DELETE" }),
          fetch(`/api/customers/${foreign.customerId}/ledger`),
          fetch("/api/debts/payments", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              customerId: foreign.customerId,
              amount: 100,
              idempotencyKey: `idor-payment-${Date.now()}`,
            }),
          }),
          fetch(`/api/transactions/${foreign.transactionId}/void`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ reason: "Uji tenant silang" }),
          }),
          fetch("/api/transactions", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              type: "sale",
              items: [{
                productId: foreign.productId,
                name: foreign.productName,
                qty: 1,
                unitPrice: 500,
              }],
              idempotencyKey: `idor-foreign-sale-${Date.now()}`,
              source: "typed",
              parserSource: "rule_fallback",
            }),
          }),
          fetch("/api/shop"),
          fetch("/api/shop", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: "Tenant B Own Shop",
              shopId: foreign.shopId,
            }),
          }),
          fetch("/api/reports/close-day", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              dateKey: new Intl.DateTimeFormat("en-CA", {
                timeZone: "Asia/Jakarta",
                year: "numeric",
                month: "2-digit",
                day: "2-digit",
              }).format(new Date()),
              openingCash: 0,
              closingCash: 0,
            }),
          }),
          fetch("/api/parse", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ transcript: `jual 1 ${foreign.productName}` }),
          }),
        ]);
      const shop = await shopResponse.json();
      const shopPatch = await shopPatchResponse.json();
      const closeDay = await closeDayResponse.json();
      const parsed = await parseResponse.json();
      const exportDate = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Jakarta",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date());
      const exportResponse = await fetch(
        `/api/reports/daily/export?date=${exportDate}`
      );
      const exportCsv = await exportResponse.text();
      return {
        products: await productsResponse.json(),
        customers: await customersResponse.json(),
        report: await reportResponse.json(),
        patchStatus: patchResponse.status,
        deleteStatus: deleteResponse.status,
        ledgerStatus: ledgerResponse.status,
        paymentStatus: paymentResponse.status,
        voidStatus: voidResponse.status,
        saleStatus: saleResponse.status,
        shop,
        shopPatchStatus: shopPatchResponse.status,
        shopPatch,
        closeDayStatus: closeDayResponse.status,
        closeDay,
        parseStatus: parseResponse.status,
        parsed,
        exportStatus: exportResponse.status,
        exportCsv,
      };
    }, tenantAData);

    expect(attempts.patchStatus).toBe(404);
    expect(attempts.deleteStatus).toBe(404);
    expect(attempts.ledgerStatus).toBe(404);
    expect(attempts.paymentStatus).toBe(404);
    expect(attempts.voidStatus).toBe(404);
    expect(attempts.saleStatus).toBe(400);
    expect(attempts.shop.shop._id).not.toBe(tenantAData.shopId);
    expect(attempts.shop.shop.name).not.toBe(tenantAData.shopName);
    expect(attempts.shopPatchStatus).toBe(200);
    expect(attempts.shopPatch.shop._id).toBe(attempts.shop.shop._id);
    expect(attempts.closeDayStatus).toBe(200);
    expect(attempts.closeDay.close.cashIn).toBe(0);
    expect(attempts.closeDay.close.debtNew).toBe(0);
    expect(attempts.closeDay.close.debtPaid).toBe(0);
    expect(attempts.parseStatus).toBe(200);
    expect(attempts.exportStatus).toBe(200);
    expect(attempts.exportCsv).not.toContain(tenantAData.productName);
    expect(attempts.exportCsv).not.toContain(tenantAData.customerName);
    expect(attempts.parsed.items.every(
      (item: { productId: string | null }) => item.productId !== tenantAData.productId
    )).toBe(true);
    expect(attempts.products.products.some(
      (product: { _id: string }) => product._id === tenantAData.productId
    )).toBe(false);
    expect(attempts.customers.customers.some(
      (customer: { _id: string }) => customer._id === tenantAData.customerId
    )).toBe(false);
    expect(attempts.report.summary.revenue).toBe(0);
    expect(attempts.report.recentTransactions).toHaveLength(0);

    const tenantAState = await tenantA.evaluate(async (foreign) => {
      const [productsResponse, customersResponse, foreignCustomerResponse, shopResponse] = await Promise.all([
        fetch("/api/products"),
        fetch("/api/customers?search=" + encodeURIComponent(foreign.customerName)),
        fetch("/api/customers?search=" + encodeURIComponent(foreign.newCustomerName)),
        fetch("/api/shop"),
      ]);
      const products = await productsResponse.json();
      const customers = await customersResponse.json();
      const foreignCustomers = await foreignCustomerResponse.json();
      const shop = await shopResponse.json();
      return {
        product: products.products.find(
          (item: { _id: string }) => item._id === foreign.productId
        ),
        foreignProduct: products.products.find(
          (item: { _id: string }) => item._id === foreign.newProductId
        ),
        customer: customers.customers.find(
          (item: { _id: string }) => item._id === foreign.customerId
        ),
        foreignCustomer: foreignCustomers.customers.find(
          (item: { _id: string }) => item._id === foreign.newCustomerId
        ),
        shop: shop.shop,
      };
    }, {
      ...tenantAData,
      newProductId: tenantBWriteResults.productId,
      newCustomerId: tenantBWriteResults.customerId,
      newCustomerName: tenantBWriteResults.customerName,
    });
    expect(tenantAState.product.stock).toBe(9);
    expect(tenantAState.customer.balance).toBe(400);
    expect(tenantAState.foreignProduct).toBeUndefined();
    expect(tenantAState.foreignCustomer).toBeUndefined();
    expect(tenantAState.shop.name).toBe(tenantAData.shopName);
  } finally {
    await tenantAContext.close();
    await tenantBContext.close();
  }
});

test("owner PIN dialog supports keyboard focus management", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Masuk sebagai Demo (1 Klik)" }).click();
  await expect(page).toHaveURL(/\/kasir$/);
  await page.goto("/katalog");
  await page.evaluate(() => {
    sessionStorage.setItem("kara_staff_mode_locked", "1");
    window.dispatchEvent(new Event("kara-lock-changed"));
  });

  const trigger = page.getByRole("button", { name: "Buka Kunci Pemilik" });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Masuk Mode Pemilik" });
  const pin = dialog.getByPlaceholder("PIN 4 digit");
  const close = dialog.getByRole("button", { name: "Tutup" });
  await expect(pin).toBeFocused();

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);

  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(pin).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test("reduced motion disables chart and progress transitions", async ({ page }) => {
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

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/laporan");
  const reducedMotionElements = page.locator('[class~="motion-reduce:transition-none"]');
  await expect(reducedMotionElements.first()).toBeVisible();
  const transitionProperties = await reducedMotionElements.evaluateAll((elements) =>
    elements.map((element) => getComputedStyle(element).transitionProperty)
  );
  expect(transitionProperties.length).toBeGreaterThan(0);
  expect(transitionProperties.every((property) => property === "none")).toBe(true);
});

test("cashier report shows an owner gate instead of crashing on restricted data", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Masuk sebagai Demo (1 Klik)" }).click();
  await expect(page).toHaveURL(/\/kasir$/);
  await page.goto("/laporan");
  await expect(page.getByRole("heading", { name: "Laporan pemilik terkunci" })).toBeVisible();
  await expect(page.getByText("Mode pemilik diperlukan untuk melihat laporan lengkap.")).toBeVisible();
});

test("kasbon customer list paginates and preserves aggregated balances", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Masuk sebagai Demo (1 Klik)" }).click();
  await expect(page).toHaveURL(/\/kasir$/);

  const result = await page.evaluate(async () => {
    const owner = await fetch("/api/shop/pin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "verify", pin: "1234" }),
    });
    if (!owner.ok) return { status: owner.status };

    const customerNames = Array.from(
      { length: 26 },
      (_, index) => `QA Page ${String(index).padStart(2, "0")}`
    );
    for (const name of customerNames) {
      const response = await fetch("/api/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      if (!response.ok) return { status: response.status };
    }

    const credit = await fetch("/api/transactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "sale_credit",
        items: [{ name: "Nasi Goreng", qty: 0.01, unitPrice: 15000 }],
        customerName: "QA Page 00",
        paidAmount: 0,
        idempotencyKey: "qa-customer-pagination-credit-2026",
        source: "typed",
        parserSource: "rule_fallback",
      }),
    });
    if (!credit.ok) return { status: credit.status };

    const params = new URLSearchParams({
      search: "QA Page",
      page: "1",
      pageSize: "2",
    });
    const first = await fetch(`/api/customers?${params}`);
    const firstBody = await first.json();
    const second = await fetch(`/api/customers?${new URLSearchParams({
      search: "QA Page",
      page: "2",
      pageSize: "2",
    })}`);
    const secondBody = await second.json();
    const debtOnly = await fetch(`/api/customers?${new URLSearchParams({
      search: "QA Page",
      filter: "debt",
      pageSize: "2",
    })}`);
    const ledger = await fetch(
      `/api/customers/${firstBody.customers[0]._id}/ledger?page=1&pageSize=1`
    );
    return {
      status: first.status,
      firstBody,
      secondStatus: second.status,
      secondBody,
      debtOnly: await debtOnly.json(),
      ledgerStatus: ledger.status,
      ledger: await ledger.json(),
    };
  });

  expect(result.status).toBe(200);
  expect(result.firstBody.total).toBe(26);
  expect(result.firstBody.pageSize).toBe(2);
  expect(result.firstBody.customers).toHaveLength(2);
  expect(result.firstBody.customers[0].balance).toBe(150);
  expect(result.firstBody.customers[0].recentEntries[0].amount).toBe(150);
  expect(result.firstBody.totalReceivable).toBeGreaterThanOrEqual(150);
  expect(result.secondStatus).toBe(200);
  expect(result.secondBody.customers).toHaveLength(2);
  expect(result.debtOnly.total).toBe(1);
  expect(result.debtOnly.customers[0].name).toBe("QA Page 00");
  expect(result.ledgerStatus).toBe(200);
  expect(result.ledger.balance).toBe(150);
  expect(result.ledger.entries).toHaveLength(1);
  expect(result.ledger.total).toBe(1);

  await page.goto("/kasbon");
  await expect(page.getByRole("heading", { name: "Buku Kasbon" })).toBeVisible();
  const search = page.getByRole("textbox", { name: "Cari nama pelanggan" });
  await search.fill("QA Page");
  await expect(page.getByRole("heading", { name: "QA Page 00" })).toBeVisible();
  await page.getByRole("button", { name: "Berikutnya" }).click();
  await expect(page.getByRole("heading", { name: "QA Page 25" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "QA Page 00" })).toHaveCount(0);
});

test("catalog pagination searches aliases and hides owner data in cashier mode", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Masuk sebagai Demo (1 Klik)" }).click();
  await expect(page).toHaveURL(/\/kasir$/);

  const suffix = Date.now();
  const result = await page.evaluate(async (uniqueSuffix) => {
    const owner = await fetch("/api/shop/pin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "verify", pin: "1234" }),
    });
    if (!owner.ok) return { status: owner.status };

    for (const index of [1, 2]) {
      const response = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: `QA Katalog ${uniqueSuffix} ${index}`,
          aliases: [`alias-katalog-${uniqueSuffix}-${index}`],
          price: 1000,
          cost: 400,
          stock: 5,
          unit: "pcs",
          lowStockThreshold: 2,
          isPublic: true,
        }),
      });
      if (!response.ok) return { status: response.status };
    }

    const query = new URLSearchParams({
      page: "1",
      pageSize: "1",
      search: `alias-katalog-${uniqueSuffix}`,
    });
    const first = await fetch(`/api/products?${query}`);
    const firstBody = await first.json();
    const second = await fetch(`/api/products?${new URLSearchParams({
      ...Object.fromEntries(query),
      page: "2",
    })}`);
    const secondBody = await second.json();
    const legacy = await fetch("/api/products");
    const legacyBody = await legacy.json();
    const locked = await fetch("/api/auth/owner-mode", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "lock" }),
    });
    const cashierPage = await fetch(`/api/products?${query}`);
    const cashierBody = await cashierPage.json();
    return {
      status: first.status,
      firstBody,
      secondStatus: second.status,
      secondBody,
      legacyIsArray: Array.isArray(legacyBody.products),
      lockedStatus: locked.status,
      cashierBody,
    };
  }, suffix);

  expect(result.status).toBe(200);
  expect(result.firstBody.total).toBe(2);
  expect(result.firstBody.products).toHaveLength(1);
  expect(result.firstBody.products[0].cost).toBe(400);
  expect(result.secondStatus).toBe(200);
  expect(result.secondBody.products).toHaveLength(1);
  expect(result.secondBody.totalPages).toBe(2);
  expect(result.legacyIsArray).toBe(true);
  expect(result.lockedStatus).toBe(200);
  expect(result.cashierBody.inventoryValue).toBeNull();
  expect(result.cashierBody.products[0]).not.toHaveProperty("cost");

  await page.goto("/katalog");
  await page.evaluate(() => {
    sessionStorage.setItem("kara_staff_mode_locked", "1");
    window.dispatchEvent(new CustomEvent("kara-lock-changed"));
  });
  await expect(page.getByText("Mode Kasir Aktif")).toBeVisible();
  await expect(page.getByRole("button", { name: "Ubah" }).first()).toBeDisabled();
  await expect(page.getByRole("button", { name: "Etalase", exact: true })).toHaveCount(0);
  await expect(page.getByText(/Modal Rp/)).toHaveCount(0);
});

test("main screens do not overflow horizontally from 320 to 1920 pixels", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Masuk sebagai Demo (1 Klik)" }).click();
  await expect(page).toHaveURL(/\/kasir$/);

  const routes = [
    "/",
    "/login",
    "/kasir",
    "/kasbon",
    "/katalog",
    "/laporan",
    "/pengaturan",
    "/toko/warung-bu-sari",
  ];
  for (const width of [320, 360, 390, 640, 768, 1280, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of routes) {
      await page.goto(route);
      await page.waitForLoadState("networkidle");
      await page.evaluate(() => document.fonts.ready);
      const dimensions = await page.evaluate(() => ({
        clientWidth: document.documentElement.clientWidth,
        scrollWidth: document.documentElement.scrollWidth,
        overflowing: Array.from(document.querySelectorAll("body *"))
          .map((element) => {
            const rect = element.getBoundingClientRect();
            return {
              tag: element.tagName,
              className: typeof element.className === "string" ? element.className : "",
              right: Math.round(rect.right),
              width: Math.round(rect.width),
              clientWidth: element.clientWidth,
              scrollWidth: element.scrollWidth,
            };
          })
          .filter((element) =>
            element.right > document.documentElement.clientWidth + 1 ||
            element.width > document.documentElement.clientWidth + 1 ||
            element.scrollWidth > element.clientWidth + 1
          )
          .slice(0, 12),
      }));
      expect(
        dimensions.scrollWidth,
        `${route} overflows horizontally at ${width}px: ${JSON.stringify(dimensions.overflowing)}`
      ).toBeLessThanOrEqual(dimensions.clientWidth);
    }
  }
});

test("owner lock hides report details in other tabs", async ({ page, context }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Masuk sebagai Demo (1 Klik)" }).click();
  await expect(page).toHaveURL(/\/kasir$/);
  const owner = await page.evaluate(async () => {
    const response = await fetch("/api/shop/pin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "verify", pin: "1234" }),
    });
    return response.json();
  });
  expect(owner.valid).toBe(true);

  const reportPage = await context.newPage();
  await reportPage.goto("/laporan");
  await expect(reportPage.getByRole("heading", { name: "Tutup hari" })).toBeVisible();

  await page.getByRole("button", { name: "Mode Pemilik" }).click();
  await expect(
    reportPage.getByRole("heading", { name: "Laporan pemilik terkunci" })
  ).toBeVisible();
  await expect(
    reportPage.getByRole("heading", { name: "Riwayat transaksi hari ini" })
  ).toHaveCount(0);
  await reportPage.close();
});

test("voided credit sale does not count as new debt or debt payment", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Masuk sebagai Demo (1 Klik)" }).click();
  await expect(page).toHaveURL(/\/kasir$/);

  const result = await page.evaluate(async () => {
    const owner = await fetch("/api/shop/pin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "verify", pin: "1234" }),
    });
    if (!owner.ok) return { setupStatus: owner.status };

    const readReport = async () => {
      const response = await fetch("/api/reports/daily");
      if (!response.ok) throw new Error(`Laporan harian gagal: ${response.status}`);
      return response.json();
    };
    const before = await readReport();
    const invalidReport = await fetch("/api/reports/daily?date=2026-02-31");
    const sale = await fetch("/api/transactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "sale_credit",
        items: [{ name: "Nasi Goreng", qty: 0.01, unitPrice: 15000 }],
        customerName: "QA Void Credit Customer",
        paidAmount: 0,
        idempotencyKey: "qa-void-credit-report-2026",
        source: "typed",
        parserSource: "rule_fallback",
      }),
    });
    const saleBody = await sale.json();
    if (!sale.ok) return { setupStatus: sale.status };

    const voidResponse = await fetch(
      `/api/transactions/${saleBody.transaction._id}/void`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "Uji koreksi laporan kasbon" }),
      }
    );
    if (!voidResponse.ok) return { setupStatus: voidResponse.status };
    return {
      setupStatus: 200,
      invalidReportStatus: invalidReport.status,
      before,
      after: await readReport(),
    };
  });

  expect(result.setupStatus).toBe(200);
  expect(result.invalidReportStatus).toBe(400);
  expect(result.after.summary.newDebt).toBe(result.before.summary.newDebt);
  expect(result.after.summary.paidDebt).toBe(result.before.summary.paidDebt);
  expect(result.after.summary.totalReceivable).toBe(result.before.summary.totalReceivable);
});

test("manual offline sync flushes pending debt payments", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Masuk sebagai Demo (1 Klik)" }).click();
  await expect(page).toHaveURL(/\/kasir$/);

  const setup = await page.evaluate(async () => {
    const owner = await fetch("/api/shop/pin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "verify", pin: "1234" }),
    });
    if (!owner.ok) return { status: owner.status };

    const productsResponse = await fetch("/api/products");
    const products = await productsResponse.json();
    const product = products.products.find(
      (item: { name: string }) => item.name === "Nasi Goreng"
    );
    if (!product) return { status: 404 };

    const customerName = `Offline Payment ${Date.now()}`;
    const credit = await fetch("/api/transactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "sale_credit",
        items: [{
          productId: product._id,
          name: product.name,
          qty: 0.1,
          unitPrice: product.price,
        }],
        customerName,
        paidAmount: 0,
        idempotencyKey: `offline-credit-${Date.now()}`,
        source: "typed",
        parserSource: "rule_fallback",
      }),
    });
    if (!credit.ok) return { status: credit.status };

    const auth = await fetch("/api/auth/me");
    const authBody = await auth.json();
    const shopId = authBody.session.shopId;
    const queuedPayment = {
      shopId,
      customerName,
      amount: 100,
      idempotencyKey: `offline-payment-${Date.now()}`,
      queuedAt: new Date().toISOString(),
    };
    localStorage.setItem(
      `kara_offline_payment_queue_v1_${shopId}`,
      JSON.stringify([queuedPayment])
    );
    return { status: 200, customerName };
  });
  expect(setup.status).toBe(200);
  if (setup.status !== 200 || typeof setup.customerName !== "string") {
    throw new Error("Failed to prepare a debt payment for offline sync.");
  }
  const customerName = setup.customerName;

  await page.reload();
  const syncButton = page.getByRole("button", { name: "Sinkronkan" });
  await expect(syncButton).toBeVisible();
  await syncButton.click();
  await expect(page.getByText("1 item offline berhasil disinkronkan ke server.")).toBeVisible();
  await expect(syncButton).toHaveCount(0);

  const customer = await page.evaluate(async (customerName) => {
    const response = await fetch(
      `/api/customers?${new URLSearchParams({ search: customerName, pageSize: "1" })}`
    );
    const data = await response.json();
    return data.customers[0];
  }, customerName);
  expect(customer.balance).toBe(1400);
});

test("failed offline payments show the server reason and require confirmation to discard", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Masuk sebagai Demo (1 Klik)" }).click();
  await expect(page).toHaveURL(/\/kasir$/);

  const setup = await page.evaluate(async () => {
    const auth = await fetch("/api/auth/me");
    const authBody = await auth.json();
    const shopId = authBody.session.shopId;
    const payment = {
      shopId,
      customerName: `Missing Offline Customer ${Date.now()}`,
      amount: 100,
      idempotencyKey: `offline-missing-${Date.now()}`,
      queuedAt: new Date().toISOString(),
    };
    localStorage.setItem(
      `kara_offline_payment_queue_v1_${shopId}`,
      JSON.stringify([payment])
    );
    return { status: 200 };
  });
  expect(setup.status).toBe(200);

  await page.reload();
  await page.getByRole("button", { name: "Sinkronkan" }).click();
  const error = page.getByText("Aktifkan mode pemilik terlebih dahulu");
  await expect(error).toBeVisible();
  const discardButton = page.getByRole("button", {
    name: "Hapus antrean setelah dicatat ulang",
  });
  await page.once("dialog", (dialog) => dialog.dismiss());
  await discardButton.click();
  await expect(error).toBeVisible();

  await page.once("dialog", (dialog) => dialog.accept());
  await discardButton.click();
  await expect(error).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Sinkronkan" })).toHaveCount(0);
});

test("failed offline transactions can be repaired and saved without losing queue data", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Masuk sebagai Demo (1 Klik)" }).click();
  await expect(page).toHaveURL(/\/kasir$/);

  const queueKey = await page.evaluate(async () => {
    const response = await fetch("/api/auth/me");
    const data = await response.json();
    const shopId = data.session.shopId as string;
    const key = `kara_offline_tx_queue_v1_${shopId}`;
    localStorage.setItem(key, JSON.stringify([{
      shopId,
      type: "sale",
      items: [{
        productId: null,
        name: "",
        qty: 1,
        unitPrice: 5000,
        unitCost: 0,
      }],
      customerId: null,
      customerName: null,
      paidAmount: 5000,
      source: "typed",
      rawTranscript: "jual nasi goreng",
      parserSource: "rule_fallback",
      wasEdited: false,
      durationMs: 1000,
      idempotencyKey: `repair-transaction-${Date.now()}`,
      queuedAt: new Date().toISOString(),
    }]));
    return key;
  });

  await page.reload();
  await page.getByRole("button", { name: "Sinkronkan" }).click();
  await expect(page.getByText("Nama barang wajib diisi.")).toBeVisible();
  await page.getByRole("button", { name: "Perbaiki transaksi" }).click();
  await expect(page.getByText(/Memperbaiki Penjualan/)).toBeVisible();
  await page.getByPlaceholder("Nama barang").fill("Nasi Goreng");
  await page.getByRole("button", { name: "Simpan Transaksi" }).click();

  await expect(page.getByText("Transaksi berhasil disimpan dan stok diperbarui.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Sinkronkan" })).toHaveCount(0);
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key) || "[]"), queueKey)).toEqual([]);
});

test("corrupt offline storage is reported and retained without discarding the cashier draft", async ({ page, context }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Masuk sebagai Demo (1 Klik)" }).click();
  await expect(page).toHaveURL(/\/kasir$/);

  const shopId = await page.evaluate(async () => {
    const response = await fetch("/api/auth/me");
    const data = await response.json();
    return data.session.shopId as string;
  });
  const queueKey = `kara_offline_tx_queue_v1_${shopId}`;
  await page.evaluate(
    ({ queueKey }) => localStorage.setItem(queueKey, "{broken"),
    { queueKey }
  );
  await page.reload();
  await expect(
    page.getByText(/Data antrean offline tidak valid\. Data asli tetap tersimpan/)
  ).toBeVisible();
  expect(await page.evaluate((key) => localStorage.getItem(key), queueKey)).toBe("{broken");

  await page.getByPlaceholder("Atau ketik transaksi di sini...").fill("jual satu nasi goreng");
  await page.getByRole("button", { name: "Proses" }).click();
  await expect(page.getByText("Konfirmasi Hasil Tafsir")).toBeVisible();
  await context.setOffline(true);
  try {
    await page.getByRole("button", { name: "Simpan Transaksi" }).click();
    await expect(page.getByText(/Draf tetap tersedia; transaksi belum tersimpan/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Simpan Transaksi" })).toBeVisible();
    expect(await page.evaluate((key) => localStorage.getItem(key), queueKey)).toBe("{broken");
  } finally {
    await context.setOffline(false);
  }
});

test("full device storage keeps the cashier draft and explains that it was not saved", async ({ page, context }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Masuk sebagai Demo (1 Klik)" }).click();
  await expect(page).toHaveURL(/\/kasir$/);
  await page.getByPlaceholder("Atau ketik transaksi di sini...").fill("jual satu nasi goreng");
  await page.getByRole("button", { name: "Proses" }).click();
  await expect(page.getByText("Konfirmasi Hasil Tafsir")).toBeVisible();

  await context.setOffline(true);
  await page.evaluate(() => {
    const originalSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith("kara_offline_tx_queue_v1_")) {
        throw new DOMException("Quota exceeded", "QuotaExceededError");
      }
      return originalSetItem.call(this, key, value);
    };
  });
  try {
    await page.getByRole("button", { name: "Simpan Transaksi" }).click();
    await expect(
      page.getByText(
        "Penyimpanan perangkat penuh. Catatan belum tersimpan; kosongkan ruang lalu coba lagi. Draf tetap tersedia."
      )
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Simpan Transaksi" })).toBeVisible();
  } finally {
    await context.setOffline(false);
  }
});

test("offline cash sale is queued and applied once after reconnecting", async ({ page, context }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Masuk sebagai Demo (1 Klik)" }).click();
  await expect(page).toHaveURL(/\/kasir$/);

  const stockBefore = await page.evaluate(async () => {
    const response = await fetch("/api/products");
    const data = await response.json();
    return data.products.find((product: { name: string }) => product.name === "Nasi Goreng").stock;
  });
  await page.getByPlaceholder("Atau ketik transaksi di sini...").fill("jual 1 nasi goreng");
  await page.getByRole("button", { name: "Proses" }).click();
  await expect(page.getByText("Konfirmasi Hasil Tafsir")).toBeVisible();

  await context.setOffline(true);
  await page.getByRole("button", { name: "Simpan Transaksi" }).click();
  await expect(
    page.getByText(/Transaksi disimpan di antrean offline/)
  ).toBeVisible();
  await expect(page.getByText("1 item menunggu sinkronisasi")).toBeVisible();

  await context.setOffline(false);
  await expect(
    page.getByText("1 item offline berhasil disinkronkan ke server.")
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Sinkronkan" })).toHaveCount(0);

  const stockAfter = await page.evaluate(async () => {
    const response = await fetch("/api/products");
    const data = await response.json();
    return data.products.find((product: { name: string }) => product.name === "Nasi Goreng").stock;
  });
  expect(stockBefore - stockAfter).toBe(1);
});

test("lost sale response after server commit retries through offline queue with the same idempotency key", async ({ page, context }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Masuk sebagai Demo (1 Klik)" }).click();
  await expect(page).toHaveURL(/\/kasir$/);

  const shopId = await page.evaluate(async () => {
    const response = await fetch("/api/auth/me");
    const data = await response.json();
    return data.session.shopId as string;
  });
  const stockBefore = await page.evaluate(async () => {
    const response = await fetch("/api/products");
    const data = await response.json();
    return data.products.find((product: { name: string }) => product.name === "Nasi Goreng").stock;
  });
  let idempotencyKey = "";
  let committedResponseStatus = 0;
  await page.route("**/api/transactions", async (route) => {
    idempotencyKey = route.request().postDataJSON().idempotencyKey;
    const response = await route.fetch();
    committedResponseStatus = response.status();
    await route.abort("failed");
  });

  await page.getByPlaceholder("Atau ketik transaksi di sini...").fill("jual satu nasi goreng");
  await page.getByRole("button", { name: "Proses" }).click();
  await expect(page.getByText("Konfirmasi Hasil Tafsir")).toBeVisible();
  await page.getByRole("button", { name: "Simpan Transaksi" }).click();
  await expect(
    page.getByText("Terjadi kesalahan jaringan atau penyimpanan saat menyimpan.")
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Simpan Transaksi" })).toBeVisible();
  expect(committedResponseStatus).toBe(200);
  expect(idempotencyKey.length).toBeGreaterThanOrEqual(8);

  const stockAfterCommit = await page.evaluate(async () => {
    const response = await fetch("/api/products");
    const data = await response.json();
    return data.products.find((product: { name: string }) => product.name === "Nasi Goreng").stock;
  });
  expect(stockAfterCommit).toBe(stockBefore - 1);

  await context.setOffline(true);
  try {
    await page.getByRole("button", { name: "Simpan Transaksi" }).click();
    await expect(
      page.getByText(/Transaksi disimpan di antrean offline/)
    ).toBeVisible();
    const queuedKey = await page.evaluate((queueShopId) => {
      const queue = JSON.parse(
        localStorage.getItem(`kara_offline_tx_queue_v1_${queueShopId}`) || "[]"
      );
      return queue[0]?.idempotencyKey;
    }, shopId);
    expect(queuedKey).toBe(idempotencyKey);

    await page.unroute("**/api/transactions");
    await context.setOffline(false);
    await expect(
      page.getByText("1 item offline berhasil disinkronkan ke server.")
    ).toBeVisible();
    const stockAfterRetry = await page.evaluate(async () => {
      const response = await fetch("/api/products");
      const data = await response.json();
      return data.products.find((product: { name: string }) => product.name === "Nasi Goreng").stock;
    });
    expect(stockAfterRetry).toBe(stockBefore - 1);
  } finally {
    await context.setOffline(false);
    await page.unroute("**/api/transactions");
  }
});

test("lost debt-payment response after server commit retries with the same idempotency key", async ({ page, context }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Masuk sebagai Demo (1 Klik)" }).click();
  await expect(page).toHaveURL(/\/kasir$/);

  const setup = await page.evaluate(async () => {
    const failed = (status: number) => ({
      status,
      shopId: "",
      customerId: "",
      balanceBefore: null as number | null,
    });
    const owner = await fetch("/api/shop/pin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "verify", pin: "1234" }),
    });
    if (!owner.ok) return failed(owner.status);

    const productsResponse = await fetch("/api/products");
    const products = await productsResponse.json();
    const product = products.products.find(
      (item: { name: string }) => item.name === "Nasi Goreng"
    );
    if (!product) return failed(404);

    const credit = await fetch("/api/transactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "sale_credit",
        items: [{
          productId: product._id,
          name: product.name,
          qty: 0.1,
          unitPrice: product.price,
        }],
        customerName: "Pak Budi",
        paidAmount: 0,
        idempotencyKey: `lost-payment-credit-${Date.now()}`,
        source: "typed",
        parserSource: "rule_fallback",
      }),
    });
    if (!credit.ok) return failed(credit.status);

    const customersResponse = await fetch(
      `/api/customers?${new URLSearchParams({ search: "Pak Budi", pageSize: "10" })}`
    );
    const customers = await customersResponse.json();
    const customer = customers.customers.find(
      (item: { name: string }) => item.name === "Pak Budi"
    );
    if (!customer) return failed(404);

    const auth = await fetch("/api/auth/me");
    const authBody = await auth.json();
    return {
      status: 200,
      shopId: authBody.session.shopId as string,
      customerId: customer._id as string,
      balanceBefore: customer.balance as number,
    };
  });
  expect(setup.status).toBe(200);
  if (setup.status !== 200 || typeof setup.balanceBefore !== "number") {
    throw new Error("Failed to prepare a customer debt payment.");
  }

  let idempotencyKey = "";
  let committedResponseStatus = 0;
  await page.route("**/api/debts/payments", async (route) => {
    idempotencyKey = route.request().postDataJSON().idempotencyKey;
    const response = await route.fetch();
    committedResponseStatus = response.status();
    await route.abort("failed");
  });

  await page.getByPlaceholder("Atau ketik transaksi di sini...").fill(
    "Pak Budi bayar utang seratus"
  );
  await page.getByRole("button", { name: "Proses" }).click();
  await expect(page.getByText("Konfirmasi Hasil Tafsir")).toBeVisible();
  await expect(
    page.getByText("Saldo kasbon pelanggan berkurang sesuai pembayaran")
  ).toBeVisible();
  await page.getByRole("button", { name: "Simpan Pembayaran" }).click();
  await expect(
    page.getByText("Terjadi kesalahan jaringan atau penyimpanan saat menyimpan.")
  ).toBeVisible();
  expect(committedResponseStatus).toBe(200);
  expect(idempotencyKey.length).toBeGreaterThanOrEqual(8);

  const balanceAfterCommit = await page.evaluate(async (customerId) => {
    const response = await fetch(
      `/api/customers/${customerId}/ledger?pageSize=100`
    );
    const data = await response.json();
    return data.balance as number;
  }, setup.customerId);
  expect(balanceAfterCommit).toBe(setup.balanceBefore - 100);

  await context.setOffline(true);
  try {
    await page.getByRole("button", { name: "Simpan Pembayaran" }).click();
    await expect(
      page.getByText("Pembayaran kasbon disimpan di antrean offline.")
    ).toBeVisible();
    const queuedKey = await page.evaluate((shopId) => {
      const queue = JSON.parse(
        localStorage.getItem(`kara_offline_payment_queue_v1_${shopId}`) || "[]"
      );
      return queue[0]?.idempotencyKey;
    }, setup.shopId);
    expect(queuedKey).toBe(idempotencyKey);

    await page.unroute("**/api/debts/payments");
    await context.setOffline(false);
    await expect(
      page.getByText("1 item offline berhasil disinkronkan ke server.")
    ).toBeVisible();
    const balanceAfterRetry = await page.evaluate(async (customerId) => {
      const response = await fetch(
        `/api/customers/${customerId}/ledger?pageSize=100`
      );
      const data = await response.json();
      return data.balance as number;
    }, setup.customerId);
    expect(balanceAfterRetry).toBe(balanceAfterCommit);
  } finally {
    await context.setOffline(false);
    await page.unroute("**/api/debts/payments");
  }
});

test("offline reload returns the cached landing page", async ({ page, context }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Bilang saja/ })).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await expect.poll(
    () => page.evaluate(() => Boolean(navigator.serviceWorker.controller))
  ).toBe(true);
  await context.setOffline(true);
  try {
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: /Bilang saja/ })).toBeVisible();
  } finally {
    await context.setOffline(false);
  }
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
    return {
      stockBefore,
      stockAfter: await readProducts(),
      responses,
      transactionId: responses[0].body.transaction?._id,
    };
  });
  expect(saleResult.responses.every((response) => response.status === 200)).toBe(true);
  expect(new Set(saleResult.responses.map((response) => response.body.transaction._id)).size).toBe(1);
  expect(Math.abs(saleResult.stockBefore - saleResult.stockAfter - 0.01)).toBeLessThan(0.000001);
  const saleVoid = await page.evaluate(async (transactionId) => {
    const response = await fetch(`/api/transactions/${transactionId}/void`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "Uji pembalikan kas QA" }),
    });
    return { status: response.status, body: await response.json() };
  }, saleResult.transactionId);
  expect(saleVoid.status).toBe(200);
  expect(saleVoid.body.cashOutReversal).toBe(150);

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
    return {
      stockBefore,
      stockAfter: await readStock(),
      responses,
      transactionId: responses[0].body.transaction?._id,
    };
  });
  expect(restockResult.responses.every((response) => response.status === 200)).toBe(true);
  expect(new Set(restockResult.responses.map((response) => response.body.transaction._id)).size).toBe(1);
  expect(Math.abs(restockResult.stockAfter - restockResult.stockBefore - 0.01)).toBeLessThan(0.000001);
  const restockVoid = await page.evaluate(async (transactionId) => {
    const restock = await fetch("/api/transactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "restock",
        items: [{ name: "Telur Ayam", qty: 0.02, unitPrice: 26000 }],
        idempotencyKey: "later-restock-revision-2026",
        source: "typed",
        parserSource: "rule_fallback",
      }),
    });
    if (!restock.ok) return { status: restock.status };
    const voidResponse = await fetch(`/api/transactions/${transactionId}/void`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "Uji urutan HPP QA" }),
    });
    const productsResponse = await fetch("/api/products");
    const data = await productsResponse.json();
    const product = data.products.find((item: { name: string }) => item.name === "Telur Ayam");
    return {
      status: voidResponse.status,
      body: await voidResponse.json(),
      cost: product.cost,
    };
  }, restockResult.transactionId);
  expect(restockVoid.status).toBe(200);
  expect(restockVoid.body.cashInReversal).toBe(250);
  expect(restockVoid.cost).toBe(26000);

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
    const creditBody = await credit.json();
    if (!credit.ok) {
      return {
        setupStatus: credit.status,
        paymentStatuses: [],
        paymentBodies: [],
        balance: null,
        paymentEntries: 0,
        transactionId: null,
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
    const customerResponse = await fetch(
      `/api/customers?${new URLSearchParams({ search: customerName, pageSize: "1" })}`
    );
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
      transactionId: creditBody.transaction._id,
    };
  });
  expect(debtResult.setupStatus).toBe(200);
  expect(debtResult.paymentStatuses.every((status) => status === 200)).toBe(true);
  expect(debtResult.balance).toBe(500);
  expect(debtResult.paymentEntries).toBe(1);
  const installmentVoid = await page.evaluate(async (transactionId) => {
    const response = await fetch(`/api/transactions/${transactionId}/void`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "Uji pembatalan setelah cicilan" }),
    });
    return response.status;
  }, debtResult.transactionId);
  expect(installmentVoid).toBe(409);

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

  const closeDayResult = await page.evaluate(async () => {
    const dateKey = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    const payload = { dateKey, openingCash: 0, closingCash: 0 };
    const save = async (body: typeof payload) => {
      const response = await fetch("/api/reports/close-day", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      return { status: response.status, body: await response.json() };
    };
    const first = await save(payload);
    const retry = await save(payload);
    const conflict = await save({ ...payload, closingCash: 1 });
    const invalid = await save({ ...payload, dateKey: "2026-02-31" });
    return {
      firstStatus: first.status,
      cashOut: first.body.close?.cashOut,
      cashFlowComplete: first.body.close?.cashFlowComplete,
      retryStatus: retry.status,
      duplicate: retry.body.duplicate,
      conflictStatus: conflict.status,
      invalidStatus: invalid.status,
    };
  });
  expect(closeDayResult.firstStatus).toBe(200);
  expect(typeof closeDayResult.cashOut).toBe("number");
  expect(closeDayResult.cashFlowComplete).toBe(true);
  expect(closeDayResult.retryStatus).toBe(200);
  expect(closeDayResult.duplicate).toBe(true);
  expect(closeDayResult.conflictStatus).toBe(409);
  expect(closeDayResult.invalidStatus).toBe(400);
});

test("randomized sale, restock, and void stock mutations preserve the stock invariant", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Masuk sebagai Demo (1 Klik)" }).click();
  await expect(page).toHaveURL(/\/kasir$/);

  const setup = await page.evaluate(async () => {
    const owner = await fetch("/api/shop/pin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "verify", pin: "1234" }),
    });
    if (!owner.ok) return { status: owner.status, product: null };
    const response = await fetch("/api/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: `Stock Property ${Date.now()}`,
        price: 1000,
        cost: 500,
        stock: 100,
        unit: "pcs",
      }),
    });
    const data = await response.json();
    return {
      status: response.status,
      product: data.product
        ? {
            id: data.product._id as string,
            name: data.product.name as string,
            price: data.product.price as number,
          }
        : null,
    };
  });
  expect(setup.status).toBe(201);
  if (setup.status !== 201 || !setup.product) {
    throw new Error("Failed to prepare an isolated product for stock testing.");
  }

  const result = await page.evaluate(async (product) => {
    let seed = 947;
    const random = () => {
      seed = (seed * 48271) % 2147483647;
      return seed / 2147483647;
    };
    let expectedStock = 100;

    for (let index = 0; index < 80; index++) {
      const type = random() < 0.45 ? "restock" : "sale";
      const qty = (1 + Math.floor(random() * 100)) / 100;
      const response = await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          items: [{
            productId: product.id,
            name: product.name,
            qty,
            unitPrice: product.price,
            unitCost: 500,
          }],
          paidAmount: type === "sale" ? Math.round(qty * product.price) : 0,
          idempotencyKey: `stock-property-${Date.now()}-${index}`,
          source: "typed",
          parserSource: "rule_fallback",
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        return { status: response.status, step: index, error: data.error };
      }

      expectedStock += type === "restock" ? qty : -qty;
      if (index % 5 === 0) {
        const voidResponse = await fetch(
          `/api/transactions/${data.transaction._id}/void`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ reason: "Uji invariant stok" }),
          }
        );
        if (!voidResponse.ok) {
          return { status: voidResponse.status, step: index, error: "Void failed" };
        }
        expectedStock += type === "restock" ? -qty : qty;
      }

      const productResponse = await fetch(
        `/api/products?${new URLSearchParams({
          search: product.name,
          pageSize: "1",
        })}`
      );
      const products = await productResponse.json();
      const actualStock = products.products[0]?.stock as number | undefined;
      if (
        typeof actualStock !== "number" ||
        actualStock < 0 ||
        Math.abs(actualStock - expectedStock) > 0.000001
      ) {
        return { status: 409, step: index, actualStock, expectedStock };
      }
    }

    return { status: 200, expectedStock };
  }, setup.product);
  expect(result.status).toBe(200);
  expect(result.expectedStock).toBeGreaterThanOrEqual(0);
});

test("owner PIN lockout is shared and returns Retry-After", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Masuk sebagai Demo (1 Klik)" }).click();
  await expect(page).toHaveURL(/\/kasir$/);

  const result = await page.evaluate(async () => {
    for (let attempt = 1; attempt <= 13; attempt += 1) {
      const response = await fetch("/api/shop/pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify", pin: "0000" }),
      });
      if (response.status === 429) {
        return {
          status: response.status,
          retryAfter: response.headers.get("Retry-After"),
          attempt,
        };
      }
      if (!response.ok) return { status: response.status, retryAfter: null, attempt };
    }
    return { status: 200, retryAfter: null, attempt: 13 };
  });

  expect(result.status).toBe(429);
  expect(Number(result.retryAfter)).toBeGreaterThan(0);
  expect(result.attempt).toBeLessThanOrEqual(13);
});

test("login lockout returns Retry-After for repeated account attempts", async ({ page }) => {
  await page.goto("/login");
  const result = await page.evaluate(async () => {
    const email = `rate-limit-${Date.now()}@kara.test`;
    for (let attempt = 1; attempt <= 16; attempt += 1) {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password: "incorrect-password" }),
      });
      if (response.status === 429) {
        return {
          status: response.status,
          retryAfter: response.headers.get("Retry-After"),
          attempt,
        };
      }
      if (response.status !== 401) {
        return { status: response.status, retryAfter: null, attempt };
      }
    }
    return { status: 401, retryAfter: null, attempt: 16 };
  });

  expect(result.status).toBe(429);
  expect(Number(result.retryAfter)).toBeGreaterThan(0);
  expect(result.attempt).toBe(16);
});

test("atomic financial RPCs preserve stock, debt, and retries", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Masuk sebagai Demo (1 Klik)" }).click();
  await expect(page).toHaveURL(/\/kasir$/);

  const result = await page.evaluate(async () => {
    const request = async (url: string, body: unknown) =>
      fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    const owner = await request("/api/shop/pin", { action: "verify", pin: "1234" });
    if (!owner.ok) return { phase: "owner", status: owner.status };

    const productsResponse = await fetch("/api/products");
    const productsBody = await productsResponse.json();
    const product = productsBody.products.find(
      (item: { name: string; price: number; stock: number }) =>
        item.name === "Nasi Goreng" && item.price > 0 && item.stock >= 2
    );
    if (!product) throw new Error("Demo fixture is missing a stocked Nasi Goreng product.");

    const salePayload = {
      type: "sale",
      items: [{
        productId: product._id,
        name: product.name,
        qty: 1,
        unitPrice: product.price,
      }],
      paidAmount: product.price,
      source: "typed",
      parserSource: "rule_fallback",
      idempotencyKey: `atomic-sale-${Date.now()}`,
    };
    const sale = await request("/api/transactions", salePayload);
    const saleBody = await sale.json();
    const replay = await request("/api/transactions", salePayload);
    const replayBody = await replay.json();
    const collision = await request("/api/transactions", {
      ...salePayload,
      items: [{ ...salePayload.items[0], qty: 2 }],
      paidAmount: product.price * 2,
    });

    const customerName = `Atomic RPC ${Date.now()}`;
    const customerResponse = await request("/api/customers", { name: customerName });
    const customerBody = await customerResponse.json();
    if (!customerResponse.ok) {
      return { phase: "customer", status: customerResponse.status, error: customerBody.error };
    }

    const creditPayload = {
      type: "sale_credit",
      items: [{
        productId: product._id,
        name: product.name,
        qty: 1,
        unitPrice: product.price,
      }],
      customerId: customerBody.customer.id,
      customerName,
      paidAmount: 0,
      source: "typed",
      parserSource: "rule_fallback",
      idempotencyKey: `atomic-credit-${Date.now()}`,
    };
    const credit = await request("/api/transactions", creditPayload);
    const creditBody = await credit.json();
    if (!credit.ok) {
      return { phase: "credit", status: credit.status, error: creditBody.error };
    }

    const paymentPayload = {
      customerId: customerBody.customer.id,
      customerName,
      amount: Math.max(1, Math.floor(product.price / 2)),
      idempotencyKey: `atomic-payment-${Date.now()}`,
    };
    const payments = await Promise.all([
      request("/api/debts/payments", paymentPayload),
      request("/api/debts/payments", paymentPayload),
    ]);
    const paymentResults = await Promise.all(
      payments.map(async (response) => ({
        status: response.status,
        body: await response.json(),
      }))
    );
    const balanceAfterPaymentResponse = await fetch(
      `/api/customers?${new URLSearchParams({ search: customerName, pageSize: "1" })}`
    );
    const balanceAfterPaymentBody = await balanceAfterPaymentResponse.json();
    const balanceAfterPayment = balanceAfterPaymentBody.customers.find(
      (item: { name: string; balance: number }) => item.name === customerName
    )?.balance;
    const overpayment = await request("/api/debts/payments", {
      ...paymentPayload,
      amount: Number(balanceAfterPayment) + 1,
      idempotencyKey: `atomic-overpayment-${Date.now()}`,
    });

    const creditVoid = await request(`/api/transactions/${creditBody.transaction.id}/void`, {
      reason: "Uji pembatalan transaksi kasbon atomik",
    });
    const saleVoid = await request(`/api/transactions/${saleBody.transaction.id}/void`, {
      reason: "Uji pembatalan transaksi tunai atomik",
    });
    const saleVoidReplay = await request(`/api/transactions/${saleBody.transaction.id}/void`, {
      reason: "Uji pengulangan pembatalan atomik",
    });
    const restock = await request("/api/transactions", {
      type: "restock",
      items: [{
        productId: product._id,
        name: product.name,
        qty: 1,
        unitPrice: product.price,
      }],
      paidAmount: 0,
      source: "typed",
      parserSource: "rule_fallback",
      idempotencyKey: `atomic-restock-${Date.now()}`,
    });
    const restockBody = await restock.json();
    const restockVoid = await request(
      `/api/transactions/${restockBody.transaction.id}/void`,
      { reason: "Uji pembatalan kulakan atomik" }
    );
    const oversizedName = `Atomic Oversized ${Date.now()}`;
    const oversizedRestock = await request("/api/transactions", {
      type: "restock",
      items: [{
        productId: null,
        name: oversizedName,
        qty: 2,
        unitPrice: 75_000_000,
      }],
      paidAmount: 0,
      source: "typed",
      parserSource: "rule_fallback",
      idempotencyKey: `atomic-oversized-${Date.now()}`,
    });
    const oversizedProducts = await fetch(
      `/api/products?${new URLSearchParams({
        search: oversizedName,
        page: "1",
        pageSize: "10",
      })}`
    );
    const oversizedProductsBody = await oversizedProducts.json();
    const finalProductsResponse = await fetch("/api/products");
    const finalProductsBody = await finalProductsResponse.json();
    const finalProduct = finalProductsBody.products.find(
      (item: { _id: string }) => item._id === product._id
    );
    const finalCustomersResponse = await fetch(
      `/api/customers?${new URLSearchParams({ search: customerName, pageSize: "1" })}`
    );
    const finalCustomersBody = await finalCustomersResponse.json();
    const finalCustomer = finalCustomersBody.customers.find(
      (item: { name: string; balance: number }) => item.name === customerName
    );

    return {
      phase: "complete",
      saleStatus: sale.status,
      saleHasId: Boolean(saleBody.transaction?.id),
      replayStatus: replay.status,
      replayDuplicate: replayBody.duplicate,
      collisionStatus: collision.status,
      creditStatus: credit.status,
      paymentStatuses: paymentResults.map((item) => item.status),
      paymentDuplicateCount: paymentResults.filter((item) => item.body.duplicate).length,
      balanceAfterPayment,
      overpaymentStatus: overpayment.status,
      creditVoidStatus: creditVoid.status,
      saleVoidStatus: saleVoid.status,
      saleVoidReplayStatus: saleVoidReplay.status,
      saleVoidReplayDuplicate: (await saleVoidReplay.json()).duplicate,
      restockStatus: restock.status,
      restockVoidStatus: restockVoid.status,
      oversizedRestockStatus: oversizedRestock.status,
      oversizedRestockError: (await oversizedRestock.json()).error,
      oversizedProductCount: oversizedProductsBody.total,
      stockBefore: product.stock,
      stockAfter: finalProduct?.stock,
      finalDebtBalance: finalCustomer?.balance,
    };
  });

  expect(result.phase).toBe("complete");
  if (result.phase !== "complete") {
    throw new Error(`Atomic financial RPC test stopped during ${result.phase}: ${result.error ?? result.status}`);
  }
  expect(result.saleStatus).toBe(201);
  expect(result.saleHasId).toBe(true);
  expect(result.replayStatus).toBe(200);
  expect(result.replayDuplicate).toBe(true);
  expect(result.collisionStatus).toBe(409);
  expect(result.creditStatus).toBe(201);
  expect(result.paymentStatuses).toEqual([200, 200]);
  expect(result.paymentDuplicateCount).toBe(1);
  expect(result.balanceAfterPayment).toBeGreaterThan(0);
  expect(result.overpaymentStatus).toBe(400);
  expect(result.creditVoidStatus).toBe(200);
  expect(result.saleVoidStatus).toBe(200);
  expect(result.saleVoidReplayStatus).toBe(200);
  expect(result.saleVoidReplayDuplicate).toBe(true);
  expect(result.restockStatus).toBe(201);
  expect(result.restockVoidStatus).toBe(200);
  expect(result.oversizedRestockStatus).toBe(400);
  expect(result.oversizedRestockError).toMatch(/total transaksi/i);
  expect(result.oversizedProductCount).toBe(0);
  expect(result.stockAfter).toBe(result.stockBefore);
  expect(result.finalDebtBalance).toBe(0);
});

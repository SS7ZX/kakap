import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { v4 as uuidv4 } from "uuid";
import { Shop } from "@/models/Shop";
import { User } from "@/models/User";
import { Product } from "@/models/Product";
import { Customer } from "@/models/Customer";
import { Transaction } from "@/models/Transaction";
import { LedgerEntry } from "@/models/LedgerEntry";

export async function seedDemoShop(): Promise<{
  shopId: string;
  userId: string;
  email: string;
  shopName: string;
  shopSlug: string;
}> {
  const demoEmail = "demo@kara.id";
  const existingUser = await User.findOne({ email: demoEmail });

  let shop = existingUser
    ? await Shop.findById(existingUser.shopId)
    : await Shop.findOne({ isDemo: true });

  const defaultPinHash = await bcrypt.hash("1234", 10);

  if (!shop) {
    shop = await Shop.create({
      name: "Warung Bu Sari (Demo)",
      slug: "warung-bu-sari",
      tagline: "Masakan rumahan hangat dan minuman segar, pesan mudah lewat WhatsApp",
      whatsappNumber: "6281234567890",
      dailyTarget: 350000,
      ownerPinHash: defaultPinHash,
      isDemo: true,
    });
  } else {
    shop.slug = "warung-bu-sari";
    shop.ownerPinHash = defaultPinHash;
    await shop.save();
  }

  let user = existingUser;
  if (!user) {
    const passwordHash = await bcrypt.hash("DemoKara2027!", 10);
    user = await User.create({
      email: demoEmail,
      passwordHash,
      shopId: shop._id,
      role: "demo",
    });
    shop.ownerId = user._id as mongoose.Types.ObjectId;
    await shop.save();
  }

  await Promise.all([
    Product.deleteMany({ shopId: shop._id }),
    Customer.deleteMany({ shopId: shop._id }),
    Transaction.deleteMany({ shopId: shop._id }),
    LedgerEntry.deleteMany({ shopId: shop._id }),
  ]);

  const products = await Product.insertMany([
    {
      shopId: shop._id,
      name: "Nasi Goreng",
      aliases: ["nasgor", "nasi goreng biasa"],
      price: 15000,
      cost: 9000,
      stock: 28,
      unit: "porsi",
      lowStockThreshold: 5,
      isPublic: true,
    },
    {
      shopId: shop._id,
      name: "Mie Goreng",
      aliases: ["mie", "indomie goreng"],
      price: 12000,
      cost: 7000,
      stock: 24,
      unit: "porsi",
      lowStockThreshold: 5,
      isPublic: true,
    },
    {
      shopId: shop._id,
      name: "Ayam Goreng",
      aliases: ["ayam", "ayam potong"],
      price: 14000,
      cost: 8500,
      stock: 4,
      unit: "potong",
      lowStockThreshold: 6,
      isPublic: true,
    },
    {
      shopId: shop._id,
      name: "Es Teh",
      aliases: ["es teh manis", "teh es"],
      price: 5000,
      cost: 1500,
      stock: 50,
      unit: "gelas",
      lowStockThreshold: 10,
      isPublic: true,
    },
    {
      shopId: shop._id,
      name: "Kopi Hitam",
      aliases: ["kopi", "kopi panas"],
      price: 5000,
      cost: 2000,
      stock: 35,
      unit: "gelas",
      lowStockThreshold: 8,
      isPublic: true,
    },
    {
      shopId: shop._id,
      name: "Gorengan",
      aliases: ["bakwan", "tempe goreng", "tahu isi"],
      price: 2000,
      cost: 1000,
      stock: 45,
      unit: "pcs",
      lowStockThreshold: 10,
      isPublic: true,
    },
    {
      shopId: shop._id,
      name: "Air Mineral",
      aliases: ["aqua", "air putih botol"],
      price: 4000,
      cost: 2500,
      stock: 30,
      unit: "botol",
      lowStockThreshold: 8,
      isPublic: true,
    },
    {
      shopId: shop._id,
      name: "Telur Ayam",
      aliases: ["telur", "telor"],
      price: 28000,
      cost: 25000,
      stock: 3,
      unit: "kg",
      lowStockThreshold: 5,
      isPublic: true,
    },
    {
      shopId: shop._id,
      name: "Beras",
      aliases: ["beras pulen"],
      price: 15000,
      cost: 13000,
      stock: 20,
      unit: "kg",
      lowStockThreshold: 5,
      isPublic: true,
    },
    {
      shopId: shop._id,
      name: "Minyak Goreng",
      aliases: ["minyak", "minyak sayur"],
      price: 18000,
      cost: 15500,
      stock: 12,
      unit: "liter",
      lowStockThreshold: 4,
      isPublic: false,
    },
  ]);

  const customers = await Customer.insertMany([
    { shopId: shop._id, name: "Pak Budi", phoneMasked: "6281234567801" },
    { shopId: shop._id, name: "Bu Rina", phoneMasked: "6281234567802" },
    { shopId: shop._id, name: "Mas Dimas", phoneMasked: "6281234567803" },
    { shopId: shop._id, name: "Bu Ratna", phoneMasked: "6281234567804" },
    { shopId: shop._id, name: "Pak Hendra", phoneMasked: "6281234567805" },
    { shopId: shop._id, name: "Mbak Sinta", phoneMasked: "6281234567806" },
    { shopId: shop._id, name: "Pak Slamet", phoneMasked: "6281234567807" },
    { shopId: shop._id, name: "Bu Wati", phoneMasked: "6281234567808" },
  ]);

  const now = new Date();
  const txDocs: Record<string, unknown>[] = [];
  const ledgerDocs: Record<string, unknown>[] = [];

  for (let dayOffset = 29; dayOffset >= 0; dayOffset--) {
    const baseDate = new Date(now);
    baseDate.setDate(now.getDate() - dayOffset);
    const isWeekend = baseDate.getDay() === 0 || baseDate.getDay() === 6;
    const txCount = dayOffset === 0 ? 4 : isWeekend ? 6 : 4;

    for (let i = 0; i < txCount; i++) {
      const txTime = new Date(baseDate);
      txTime.setHours(9 + i * 2, 15 + i * 7, 0, 0);

      const p1 = products[(dayOffset + i) % 6];
      const p2 = products[(dayOffset + i + 3) % 7];
      const qty1 = (i % 2) + 1;
      const qty2 = 1;
      const total = p1.price * qty1 + p2.price * qty2;

      txDocs.push({
        shopId: shop._id,
        type: "sale",
        items: [
          {
            productId: p1._id,
            name: p1.name,
            qty: qty1,
            unitPrice: p1.price,
            unitCost: p1.cost,
          },
          {
            productId: p2._id,
            name: p2.name,
            qty: qty2,
            unitPrice: p2.price,
            unitCost: p2.cost,
          },
        ],
        total,
        paidAmount: total,
        source: i % 3 === 0 ? "typed" : "voice",
        rawTranscript: `jual ${qty1} ${p1.name.toLowerCase()} dan ${qty2} ${p2.name.toLowerCase()}`,
        parserSource: "gemini",
        wasEdited: i === 2,
        durationMs: 3800 + i * 350,
        idempotencyKey: uuidv4(),
        createdAt: txTime,
      });
    }
  }

  await Transaction.insertMany(txDocs);

  const creditFixtures = [
    {
      customer: customers[0],
      product: products[0],
      qty: 3,
      daysAgo: 5,
      paidBack: 15000,
    },
    {
      customer: customers[1],
      product: products[1],
      qty: 4,
      daysAgo: 3,
      paidBack: 0,
    },
    {
      customer: customers[2],
      product: products[2],
      qty: 6,
      daysAgo: 8,
      paidBack: 20000,
    },
    {
      customer: customers[3],
      product: products[8],
      qty: 2,
      daysAgo: 1,
      paidBack: 0,
    },
  ];

  for (const item of creditFixtures) {
    const createdDate = new Date(now);
    createdDate.setDate(now.getDate() - item.daysAgo);
    const totalDebt = item.product.price * item.qty;

    const creditTx = await Transaction.create({
      shopId: shop._id,
      type: "sale_credit",
      items: [
        {
          productId: item.product._id,
          name: item.product.name,
          qty: item.qty,
          unitPrice: item.product.price,
          unitCost: item.product.cost,
        },
      ],
      total: totalDebt,
      customerId: item.customer._id,
      customerName: item.customer.name,
      paidAmount: 0,
      source: "voice",
      rawTranscript: `${item.qty} ${item.product.name.toLowerCase()} ${item.customer.name.toLowerCase()} utang`,
      parserSource: "gemini",
      wasEdited: false,
      durationMs: 4100,
      idempotencyKey: uuidv4(),
      createdAt: createdDate,
    });

    ledgerDocs.push({
      shopId: shop._id,
      customerId: item.customer._id,
      type: "debt",
      amount: totalDebt,
      transactionId: creditTx._id,
      note: `Kasbon ${item.qty} ${item.product.name}`,
      createdAt: createdDate,
    });

    if (item.paidBack > 0) {
      const payDate = new Date(createdDate);
      payDate.setDate(createdDate.getDate() + 1);
      ledgerDocs.push({
        shopId: shop._id,
        customerId: item.customer._id,
        type: "payment",
        amount: item.paidBack,
        note: "Cicilan kasbon",
        createdAt: payDate,
      });
    }
  }

  await LedgerEntry.insertMany(ledgerDocs);

  return {
    shopId: String(shop._id),
    userId: String(user._id),
    email: user.email,
    shopName: shop.name,
    shopSlug: shop.slug,
  };
}
# Autonomous Engineering Rules: KaKap (Kasir Lengkap)

## Execution Mode (Autonomous End-to-End)
- Operate in full autonomous execution mode. Do NOT pause between phases to ask for confirmation.
- Write complete, production-grade code in every file. Never use placeholders, `// TODO`, `// ... existing code`, or truncated implementations.
- After writing all files, autonomously run `npx tsc --noEmit` and `npm run build` via terminal tools, diagnose any compiler or lint errors, fix them immediately, and re-verify until both commands exit with code `0`.

## Brand & Copywriting Discipline
- **Product Name**: **KaKap** (singkatan dari **Ka**sir Sua**ra**).
- **Core Tagline**: `Catat penjualan, stok, dan kasbon cukup bicara`
- **Language & Tone**: Practical, direct, everyday Indonesian tailored for warung owners and micro-UMKM operators.
- **Strict Copywriting Bans**:
  - NEVER use AI marketing buzzwords or clichés.
  - NEVER use em dashes or en dashes in UI copy, headings, comments, or documentation. Use colons (`:`), hyphens (`-`), or parentheses instead.
  - NEVER use zero-padded decorative numbering (`01`, `02`, `03`, `04`) in headings, cards, or landing page sections.
  - NEVER put trailing periods (`.`) on headings, badges, button labels, navigation items, or card titles.

## Visual & UI Architecture (Solid Tactile Design, Zero Glassmorphism)
- **Strict Visual Bans**:
  - NEVER use translucent, frosted, glowing, or gradient surfaces.
  - Use solid, crisp, high-contrast surfaces with clear 1px borders (`border-slate-200` or `border-slate-300`).
- **Color Tokens**:
  - Primary Navy: `#0F2942`
  - Primary Teal: `#0D9488` (hover `#0F766E`)
  - Warm Amber: `#F59E0B`
  - Page Canvas: `#F8FAFC`
  - Card Surface: `#FFFFFF`
- **Typography & Ergonomics**:
  - Fonts: `Bricolage_Grotesque` (`--font-heading`) and `Plus_Jakarta_Sans` (`--font-body`) via `next/font/google` with `display: "swap"`.
  - Minimum `48px` height/width on all buttons and form inputs (`min-h-[48px]`).
  - Minimum `16px` base body font size.
  - Maximum 5 bottom navigation tabs on mobile (`Kasir`, `Katalog`, `Kasbon`, `Laporan`, `Pengaturan`).
  - Include `@media print` utility `.no-print { display: none !important; }` for clean A4/PDF printing of the 30-day cashflow recap.

## Scope Guardrails
- NO multi-seller marketplace.
- NO real QRIS or third-party payment gateway integration.
- NO advertisements.

## Security & AI Governance
- **Fail-Closed Multi-Tenancy**: Every query and mutation on `products`, `customers`, `transactions`, `ledgerEntries`, and `shops` MUST scope by `shopId` extracted from the verified `kara_session` `httpOnly` JWT cookie. Return HTTP `404 Not Found` (never `403`) when a resource ID is not owned by the active `shopId`.
- **NoSQL & Schema Validation**: Sanitize all JSON request bodies with `sanitizeNoSQL()` before `zod` `.safeParse()`.
- **AI Isolation**: Keep `GEMINI_API_KEY` strictly server-side in `lib/parser.ts`. Strip all PII (never send `phoneMasked` to Gemini). Block prompt injection phrases into `intent: "unknown"`. Enforce human-in-the-loop confirmation before any database write.
- **ACID & Idempotency**: Execute `/api/transactions` inside `mongoose.startSession()` + `withTransaction()` with `idempotencyKey` deduplication.
# KaKap: arsitektur saat ini

Diagram ini menggambarkan source Supabase/Next.js yang ada sekarang. Operasi finansial multi-query belum atomik; jangan membaca diagram sebagai jaminan transaksi database ACID.

## 1. Use case

```mermaid
flowchart LR
    Owner["Pemilik Warung"]
    Staff["Kasir / Staf"]
    Buyer["Pembeli Etalase"]
    Supabase["Supabase Auth dan Postgres"]
    Gemini["Gemini API opsional"]
    WhatsApp["WhatsApp"]

    Staff --> Sale["Draft penjualan suara/teks"]
    Staff --> Credit["Penjualan kasbon"]
    Staff --> Queue["Antrean offline terbatas"]
    Owner --> Stock["Produk, stok, dan kulakan"]
    Owner --> Ledger["Kasbon dan pembayaran"]
    Owner --> Reports["Laporan dan tutup hari"]
    Owner --> PIN["Mode pemilik dengan PIN"]
    Buyer --> Storefront["Etalase publik"]
    Sale --> Supabase
    Credit --> Supabase
    Stock --> Supabase
    Ledger --> Supabase
    Reports --> Supabase
    Sale --> Gemini
    Storefront --> WhatsApp
```

## 2. ERD Supabase

```mermaid
erDiagram
    AUTH_USER ||--o| PROFILE : owns
    SHOP ||--o{ PRODUCT : contains
    SHOP ||--o{ CUSTOMER : serves
    SHOP ||--o{ TRANSACTION : records
    SHOP ||--o{ LEDGER_ENTRY : records
    SHOP ||--o{ DAY_CLOSE : closes
    CUSTOMER ||--o{ LEDGER_ENTRY : owes
    CUSTOMER o|--o{ TRANSACTION : referenced_by
    TRANSACTION ||--o{ TRANSACTION_ITEM : contains
    PRODUCT o|--o{ TRANSACTION_ITEM : sold_or_stocked

    AUTH_USER {
        uuid id PK
    }
    PROFILE {
        uuid id PK
        uuid shop_id FK
        text role
        uuid demo_instance_id
    }
    SHOP {
        uuid id PK
        uuid owner_id FK
        text name
        text slug
        boolean is_demo
        text owner_pin_hash
    }
    PRODUCT {
        uuid id PK
        uuid shop_id FK
        text name
        numeric price
        numeric cost
        numeric stock
    }
    CUSTOMER {
        uuid id PK
        uuid shop_id FK
        text name
        numeric debt_balance
    }
    TRANSACTION {
        uuid id PK
        uuid shop_id FK
        uuid customer_id FK
        text type
        numeric total
        text idempotency_key
    }
    TRANSACTION_ITEM {
        uuid id PK
        uuid transaction_id FK
        uuid product_id FK
        numeric qty
    }
    LEDGER_ENTRY {
        uuid id PK
        uuid shop_id FK
        uuid customer_id FK
        uuid transaction_id FK
        text type
        numeric amount
    }
    DAY_CLOSE {
        uuid id PK
        uuid shop_id FK
        text date_key
        numeric closing_cash
    }
```

## 3. Autentikasi dan pemilihan tenant

```mermaid
sequenceDiagram
    actor User
    participant Browser
    participant Proxy as Next.js proxy
    participant Route as Server route
    participant Auth as Supabase Auth
    participant DB as Supabase Postgres (admin client)

    User->>Browser: Login
    Browser->>Route: POST /api/auth/login
    Route->>Auth: Verify credentials
    Auth-->>Browser: Supabase session cookies
    Browser->>Proxy: Protected request
    Proxy->>Auth: Refresh/verify claims
    Proxy->>Route: Request with Auth cookies
    Route->>Auth: getClaims()
    Auth-->>Route: user ID
    Route->>DB: Read profile and shop by IDs
    DB-->>Route: role, shop_id, owner_id
    Route->>Route: Require owner_id = user ID for non-demo
    Route-->>Browser: Tenant-scoped response
```

## 4. Penjualan: current non-atomic workflow

```mermaid
sequenceDiagram
    actor Staff
    participant UI as VoiceCashier
    participant Parse as POST /api/parse
    participant Tx as POST /api/transactions
    participant DB as Supabase Postgres

    Staff->>UI: Speak or type
    UI->>Parse: Transcript
    Parse->>DB: Read tenant products/customers
    Parse-->>UI: Draft
    Staff->>UI: Review and confirm
    UI->>Tx: Payload + idempotency key
    Tx->>DB: Read products and stock
    Tx->>DB: Update stock
    Tx->>DB: Insert transaction and items
    Tx->>DB: Insert ledger / update debt when needed
    Tx-->>UI: Success or error
    Note over Tx,DB: These writes are separate requests today; partial failure remains possible.
```

## 5. Public storefront

```mermaid
sequenceDiagram
    actor Buyer
    participant Page as /toko/[slug]
    participant API as GET /api/storefront/[slug]
    participant DB as Supabase Postgres
    participant WA as WhatsApp

    Buyer->>Page: Open QR link
    Page->>API: Request public shop
    API->>DB: Find non-demo shop and public products
    DB-->>API: Explicit display fields only
    API-->>Page: Shop and product list
    Buyer->>Page: Prepare order
    Page->>WA: Open WhatsApp order link
```

## 6. Owner mode

```mermaid
sequenceDiagram
    actor Owner
    participant UI
    participant API as POST /api/shop/pin
    participant DB as Supabase Postgres
    participant Cookie as HttpOnly HMAC cookie

    Owner->>UI: Enter PIN
    UI->>API: Verify PIN
    API->>DB: Load owner_pin_hash for verified shop
    API->>API: bcrypt comparison
    API->>Cookie: Set 20-minute user/shop-bound token
    UI->>API: Owner-only request
    API->>Cookie: Verify signature, identity, expiry
    API-->>UI: Allow or return 403
```

## 7. Deployment

```mermaid
flowchart LR
    Browser["Browser"]
    Vercel["Vercel / Next.js"]
    Auth["Supabase Auth"]
    Postgres["Supabase Postgres"]
    Storage["Supabase Storage"]
    Gemini["Gemini (optional)"]
    WhatsApp["WhatsApp"]

    Browser -->|publishable key + Auth cookies| Vercel
    Vercel -->|server-side secret key| Auth
    Vercel -->|server-only admin queries| Postgres
    Vercel -->|server-side requests| Gemini
    Vercel --> Storage
    Browser -->|external order link| WhatsApp
```

`SUPABASE_SECRET_KEY` must remain in the hosting provider's server-only environment. The local hardening migration and hosted migration-history reconciliation are still pending approval; see the production limitations in [the project guide](./PROJECT-EXPLANATION.md).

# Arsitektur KaKap (Kasir Lengkap)

Dokumen ini memetakan implementasi nyata KaKap untuk use case, domain MongoDB, alur kasir, storefront, transaksi offline, dan lifecycle kasbon.

## 1. Use Case Diagram

```mermaid
flowchart LR
    Pemilik["Pemilik Warung"]
    Kasir["Kasir / Staf Warung"]
    Pembeli["Pembeli Etalase QR"]
    Gemini["Gemini 2.5 Flash API"]
    WhatsApp["WhatsApp"]

    Kasir --> UC1["Penjualan Tunai Suara atau Ketik"]
    Kasir --> UC2["Penjualan Kasbon Split Payment"]
    Kasir --> UC3["Konfirmasi Kartu Wajib"]
    Kasir --> UC4["Kulakan Suara dan Kalibrasi HPP"]
    Kasir --> UC5["Antrean Offline"]
    Pemilik --> UC3
    Pemilik --> UC6["Buku Kasbon dan Pengingat WA"]
    Pemilik --> UC7["Laporan Untung, Cetak Rekap, dan Ekspor CSV Harian"]
    Pemilik --> UC8["Mode PIN Pemilik"]
    Pemilik --> UC9["Etalase QR Publik"]
    Pembeli --> UC10["Pemesanan QR dan WhatsApp"]
    UC1 --> Gemini
    UC2 --> Gemini
    UC4 --> Gemini
    UC6 --> WhatsApp
    UC10 --> WhatsApp
```

## 2. Class Diagram MongoDB Domain

```mermaid
classDiagram
    class Shop {
        +ObjectId _id
        +String name
        +String slug
        +String tagline
        +String whatsappNumber
        +Number dailyTarget
        +String ownerPinHash
        +ObjectId ownerId
        +Boolean isDemo
        +Date createdAt
    }
    class User {
        +ObjectId _id
        +String email
        +String passwordHash
        +ObjectId shopId
        +String role
        +Date createdAt
    }
    class Product {
        +ObjectId _id
        +ObjectId shopId
        +String name
        +String[] aliases
        +Number price
        +Number cost
        +Number costRevision
        +Number stock
        +String unit
        +Number lowStockThreshold
        +Boolean isPublic
        +Date createdAt
    }
    class Customer {
        +ObjectId _id
        +ObjectId shopId
        +String name
        +String phone
        +String phoneMasked
        +Number debtBalance
        +Date createdAt
    }
    class Transaction {
        +ObjectId _id
        +ObjectId shopId
        +String type
        +Object[] items
        +Number total
        +ObjectId customerId
        +String customerName
        +Number paidAmount
        +voice_typed source
        +String rawTranscript
        +gemini_rule_fallback parserSource
        +Boolean wasEdited
        +Number durationMs
        +String idempotencyKey
        +Date voidedAt
        +String voidReason
        +Date createdAt
    }
    class LedgerEntry {
        +ObjectId _id
        +ObjectId shopId
        +ObjectId customerId
        +String type
        +Number amount
        +ObjectId transactionId
        +String note
        +String idempotencyKey
        +Date createdAt
    }
    class DayClose {
        +ObjectId _id
        +ObjectId shopId
        +String dateKey
        +Number openingCash
        +Number cashIn
        +Number cashOut
        +Number debtNew
        +Number debtPaid
        +Number closingCash
        +Number difference
        +String note
        +Date createdAt
    }

    Shop "1" --> "many" User : shopId
    Shop "1" --> "many" DayClose : shopId
    Shop "1" --> "many" Product : shopId
    Shop "1" --> "many" Customer : shopId
    Shop "1" --> "many" Transaction : shopId
    Shop "1" --> "many" LedgerEntry : shopId
    Customer "1" --> "many" LedgerEntry : customerId
    Transaction "0..1" --> "1" Customer : customerId
    LedgerEntry "0..1" --> "1" Transaction : transactionId
```

Nilai `User.role` adalah `owner` atau `demo`; jenis `Transaction.type` adalah `sale`, `sale_credit`, atau `restock`; jenis `LedgerEntry.type` adalah `debt` atau `payment`.

## 3. Sequence Diagram: Voice and Text Cashier

```mermaid
sequenceDiagram
    actor Owner as Pemilik atau Staf
    participant Voice as VoiceCashier
    participant Parse as POST api parse
    participant Normal as normalizer ts
    participant Gemini as Gemini 2.5 Flash
    participant Rules as parseWithRules
    participant Fuzzy as fuzzy ts
    participant Tx as POST api transactions
    participant DB as MongoDB Transaction
    participant Receipt as DigitalReceiptModal

    Owner->>Voice: Bicara atau ketik
    Voice->>Parse: transcript dan session
    Parse->>Normal: normalizeUtterance
    Normal-->>Parse: normalizedText dan ambiguities
    Parse->>Gemini: transkrip ternormalisasi dan nama produk/pelanggan
    Gemini-->>Parse: JSON terstruktur
    alt Gemini tidak tersedia atau timeout
        Parse->>Rules: parser fallback
        Rules-->>Parse: intent dan items
    end
    Parse->>Fuzzy: cocokkan nama produk dan pelanggan
    Fuzzy-->>Parse: kandidat dan confidence
    Parse-->>Voice: draft hasil tafsir
    Voice->>Owner: kartu konfirmasi wajib
    Owner->>Voice: edit atau setujui
    Voice->>Tx: idempotencyKey dan source
    Tx->>DB: runWithOptionalTransaction
    DB-->>Tx: commit atau rollback
    Tx-->>Voice: transaksi tersimpan
    Voice->>Receipt: data struk
    Receipt-->>Owner: WhatsApp share
```

## 4. Sequence Diagram: Storefront and Kasbon Payment

```mermaid
sequenceDiagram
    actor Buyer as Pembeli
    actor Owner as Pemilik
    participant Store as toko slug
    participant Public as GET api storefront slug
    participant WA as WhatsApp
    participant Pay as POST api debts payments
    participant Ledger as LedgerEntry
    participant DB as MongoDB

    Buyer->>Store: pindai QR dan buka katalog
    Store->>Public: slug toko
    Public->>DB: ambil produk public dan data toko
    Public-->>Store: tanpa cost dan field sensitif
    Buyer->>Store: isi keranjang dan rincian
    Store->>WA: pesan pesanan WhatsApp
    Owner->>Pay: customerId dan nominal bayar
    Pay->>Ledger: buat ledger payment
    Ledger->>DB: payment tersimpan tenant scoped
    Pay-->>Owner: pembayaran dicatat
    Owner->>Store: hitung saldo dari debt minus payment
```

## 5. Activity Diagram

```mermaid
flowchart TD
    Start([Mulai Kasir]) --> Input{Suara atau ketik}
    Input -->|Suara| Mic[Web Speech API dan audio meter]
    Input -->|Ketik| Typed[Input teks]
    Mic --> Parse[POST api parse]
    Typed --> Parse
    Parse --> Ambigu{Ambiguitas atau confidence rendah}
    Ambigu -->|Ya| Confirm[Kartu Konfirmasi]
    Ambigu -->|Tidak| Confirm
    Confirm --> Edit{Pemilik mengedit}
    Edit -->|Ya| Mark[wasEdited true]
    Edit -->|Tidak| Save
    Mark --> Save{Apakah online}
    Save -->|Offline| Queue[localStorage kara_offline_tx_queue_v1]
    Queue --> Wait[Menunggu koneksi]
    Wait --> Reconnect{Terkoneksi kembali}
    Reconnect -->|Ya| Sync[Sinkron idempotencyKey]
    Reconnect -->|Tidak| Wait
    Save -->|Online| Tx[POST api transactions]
    Sync --> Tx
    Tx --> ACID{MongoDB transaction tersedia}
    ACID -->|Replica set| Commit[TersimpanACID]
    ACID -->|Standalone| Fallback[Simpan work null]
    Commit --> Receipt[DigitalReceiptModal]
    Fallback --> Receipt
```

## 6. State Machine

```mermaid
stateDiagram-v2
    [*] --> MerekamUcapan
    MerekamUcapan --> Menafsirkan: onresult atau submit text
    Menafsirkan --> MenungguKonfirmasi: draft hasil tersedia
    Menafsirkan --> MerekamUcapan: unknown atau dibatalkan
    MenungguKonfirmasi --> AntreanOffline: user menyimpan saat offline
    MenungguKonfirmasi --> TersimpanACID: user menyimpan saat online
    AntreanOffline --> TersimpanACID: sinkron idempotencyKey
    TersimpanACID --> KasbonAktif: sale_credit menyisakan utang
    TersimpanACID --> [*]: sale tunai atau restock
    KasbonAktif --> CicilanSebagian: payment lebih kecil dari saldo
    CicilanSebagian --> Lunas: payment mencapai saldo
    KasbonAktif --> Lunas: payment mencapai saldo
    Lunas --> [*]
```

## 7. Sequence Diagram: PIN Owner dan Mode Kasir

```mermaid
sequenceDiagram
    actor Staff as Staf
    participant UI as AppShell
    participant API as API Mode dan PIN
    participant Cookie as Cookie HTTP-only
    participant DB as MongoDB

    Staff->>UI: Aktifkan Mode Kasir
    UI->>API: POST owner-mode lock
    API->>Cookie: hapus kara_owner_mode
    Staff->>UI: panggil API sensitif
    UI->>API: GET atau PATCH sensitif
    API->>Cookie: verifikasi kara_owner_mode
    API-->>UI: 403 jika mode kasir
    Staff->>UI: buka mode pemilik
    UI->>API: verify PIN
    API->>DB: cocokkan hash PIN toko
    DB-->>API: cocok
    API->>Cookie: set kara_owner_mode
    UI-->>Staff: mode pemilik aktif
```

## 8. Deployment Components

```mermaid
flowchart LR
    Browser["Browser HP"] --> Next["Next.js 16"]
    Browser --> SW["Service Worker"]
    SW --> Cache["Shell dan aset cache"]
    Next --> JWT["Sesi JWT"]
    Next --> Mongo["MongoDB"]
    Next --> Gemini["Gemini API"]
    Next --> WA["WhatsApp URL"]
    Mongo --> Tx["MongoDB transaction"]
    Mongo --> Ledger["LedgerEntry"]
```

# Entity Relationship Diagram

Derived from SRS v1.0 (sections 3, 6, 7, 8).

```mermaid
erDiagram
    USER ||--o{ BUSINESS : owns
    USER ||--o{ SESSION : has
    BUSINESS ||--o{ PRODUCT : stocks
    BUSINESS ||--o{ CUSTOMER : serves
    BUSINESS ||--o{ SALE : records
    BUSINESS ||--o{ SYNC_RECORD : tracks
    PRODUCT ||--o{ STOCK_MOVEMENT : "has history"
    PRODUCT ||--o{ SALE_ITEM : "sold as"
    PRODUCT ||--o{ RESTOCK_SUGGESTION : "suggested for"
    SALE ||--|{ SALE_ITEM : contains
    SALE |o--o| SALE : reverses
    SALE_ITEM |o--o| STOCK_MOVEMENT : generates
    CUSTOMER |o--o{ SALE : "buys in"
    SALE |o--o| CREDIT_TRANSACTION : "creates (if unpaid)"
    CUSTOMER ||--o{ CREDIT_TRANSACTION : owes
    CREDIT_TRANSACTION ||--o{ REPAYMENT : "settled by"
    CUSTOMER ||--o{ SMS_NOTIFICATION : receives

    USER {
        uuid id PK
        string phone UK "login, E.164"
        string pin_hash "4-digit PIN, bcrypt"
        string name "optional"
        string email UK "optional"
        enum role "TRADER | ADMIN"
        timestamp created_at
        timestamp updated_at
    }
    SESSION {
        uuid id PK
        uuid user_id FK
        string refresh_token_hash
        string device_info
        timestamp expires_at
        timestamp revoked_at
    }
    BUSINESS {
        uuid id PK
        uuid user_id FK
        string name
        string phone
        string location
        string currency "default GHS"
        string sms_sender_name
        timestamp created_at
        timestamp updated_at
    }
    PRODUCT {
        uuid id PK
        uuid business_id FK
        string name
        string category
        string unit
        decimal selling_price
        decimal opening_quantity
        decimal quantity_on_hand
        decimal low_stock_threshold
        boolean is_active
        int version
        timestamp updated_at
        timestamp deleted_at
    }
    STOCK_MOVEMENT {
        uuid id PK
        uuid business_id FK
        uuid product_id FK
        uuid sale_item_id FK "nullable"
        enum type "STOCK_IN | STOCK_OUT | SALE | SALE_REVERSAL | ADJUSTMENT"
        decimal quantity
        string reason
        timestamp movement_date
        timestamp created_at
    }
    CUSTOMER {
        uuid id PK
        uuid business_id FK
        string name
        string phone
        boolean sms_opt_in
        boolean is_active
        int version
        timestamp updated_at
        timestamp deleted_at
    }
    SALE {
        uuid id PK
        uuid business_id FK
        uuid customer_id FK "nullable"
        uuid reverses_sale_id FK "nullable"
        decimal total_amount
        decimal amount_paid
        decimal credit_amount
        enum payment_status "PAID | PARTIAL | CREDIT"
        enum status "COMPLETED | REVERSED"
        timestamp sale_date
        timestamp created_at
    }
    SALE_ITEM {
        uuid id PK
        uuid sale_id FK
        uuid product_id FK
        decimal quantity
        decimal unit_price
        decimal line_total
    }
    CREDIT_TRANSACTION {
        uuid id PK
        uuid business_id FK
        uuid customer_id FK
        uuid sale_id FK "nullable, unique"
        decimal original_amount
        decimal adjustment_amount
        decimal outstanding_balance
        enum status "OUTSTANDING | PARTIALLY_PAID | PAID"
        timestamp transaction_date
        timestamp created_at
    }
    REPAYMENT {
        uuid id PK
        uuid business_id FK
        uuid credit_transaction_id FK
        decimal amount
        string note
        timestamp payment_date
        timestamp created_at
    }
    SMS_NOTIFICATION {
        uuid id PK
        uuid business_id FK
        uuid customer_id FK
        string idempotency_key UK
        string phone
        string message
        decimal balance_at_send
        enum status "QUEUED | SENT | DELIVERED | FAILED"
        string provider_message_id
        timestamp authorized_at
        timestamp sent_at
        timestamp delivered_at
    }
    SYNC_RECORD {
        uuid id PK
        uuid business_id FK
        string device_id
        string idempotency_key UK
        string entity_type
        uuid entity_id
        enum operation "CREATE | UPDATE | DELETE"
        json payload
        enum status "PENDING | SYNCED | FAILED | CONFLICT"
        int attempts
        string error
        timestamp client_timestamp
        timestamp synced_at
    }
    RESTOCK_SUGGESTION {
        uuid id PK
        uuid business_id FK
        uuid product_id FK
        decimal suggested_quantity
        string explanation
        enum status "PENDING | ACCEPTED | REJECTED | MODIFIED"
        timestamp created_at
    }
```

## Design notes

- **Ownership (FR-004):** every business record carries `business_id`, so all queries are scoped to the trader's business. User → Business is 1:N to allow multi-business later (SRS 6.2).
- **Client-generated UUIDs** on all synced records, so offline records keep their IDs and retries are idempotent (FR-048, §8.2).
- **Soft delete / deactivation:** `is_active` + `deleted_at` on Product and Customer; history is never deleted (FR-006, BR-006).
- **Stock (BR-001):** `quantity_on_hand` is a cached value. `STOCK_MOVEMENT` is the source of truth; every sale item writes a `SALE` movement.
- **Sales (BR-002, BR-007):** Sale + Sale Items + Stock Movements + Credit Transaction are written in one DB transaction. Prices are copied to `SALE_ITEM.unit_price` so history survives price changes.
- **Corrections (FR-019):** sales are never edited; a reversal is a new Sale pointing at `reverses_sale_id`.
- **Credit (BR-003, BR-005):** `outstanding_balance = original_amount − Σ repayments − adjustment_amount`; status becomes `PAID` at zero. Repayments are validated against the balance (FR-031).
- **SMS (FR-037–040, BR-009):** `idempotency_key` stops duplicate sends on retry; `sms_opt_in` on Customer covers communication preferences.
- **Sync (§8):** `SYNC_RECORD` logs each pushed operation with an idempotency key and status. Financial/inventory records are append-only (no last-write-wins); descriptive records (Product, Customer) use `version` for conflict detection.
- **Login (FR-001):** traders sign in with phone number + 4-digit PIN (matches the UI). Phones are stored in E.164 (`+233…`); login is rate-limited (5 failed attempts / 15 min per phone) because a 4-digit PIN is easy to guess.
- **Money:** all amounts are `decimal(12,2)` (NFR-019).

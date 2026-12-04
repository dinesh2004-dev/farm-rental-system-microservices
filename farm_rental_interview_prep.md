# 🎯 Farm Equipment Rental System — Technical Interview Prep Guide

> **Purpose**: Complete Q&A reference for technical assessments. All answers are validated against the actual codebase.
> **Services**: user-service, equipment-service, booking-service, payment-service, api-gateway, eureka-server, maps-service, ledger-service, common (shared events module)

---

## 📐 System Architecture Overview Diagram

```mermaid
graph TB
    Client["Client / Frontend"]

    subgraph Infrastructure
        Gateway["API Gateway"]
        Eureka["Eureka Server"]
        Kafka["Apache Kafka"]
    end

    subgraph Business_Services["Business Services"]
        US["User Service"]
        ES["Equipment Service"]
        BS["Booking Service"]
        PS["Payment Service"]
        MS["Maps Service"]
        LS["Ledger Service"]
    end

    subgraph Databases
        DB1["User DB"]
        DB2["Equipment DB"]
        DB3["Booking DB"]
        DB4["Payment DB"]
    end

    Client -->|"HTTP + JWT"| Gateway
    Gateway -->|"HMAC Headers"| US
    Gateway -->|"HMAC Headers"| ES
    Gateway -->|"HMAC Headers"| BS
    Gateway -->|"HMAC Headers"| PS

    US --> DB1
    ES --> DB2
    BS --> DB3
    PS --> DB4

    US -.->|"Feign"| MS
    US -.->|"Feign"| ES

    BS -->|"Events"| Kafka
    ES -->|"Events"| Kafka
    PS -->|"Events"| Kafka
    Kafka -->|"Events"| BS
    Kafka -->|"Events"| ES
    Kafka -->|"Events"| PS

    Eureka -.->|"Registry"| US
    Eureka -.->|"Registry"| ES
    Eureka -.->|"Registry"| BS
    Eureka -.->|"Registry"| PS
```

---

# PART 1 — QUESTIONS ASKED IN MOCK INTERVIEW

---

## Q1: Architecture Overview

### ❓ Question
> *"Walk me through the high-level architecture of your Farm Equipment Rental System. What are the services you built, how do they communicate, and what is the role of each service?"*

### ✅ Ideal Answer

> The system is an event-driven microservices platform with **8 services** and a shared **common module**:
>
> **Business Services:**
> - **User Service** — Handles user registration, login (JWT generation), and profile management. During registration, it calls the **Maps Service** via Feign to convert a physical address (e.g., "LB Nagar Metro Station") into latitude/longitude coordinates using the LocationIQ API, which helps calculate distances between users and equipment.
> - **Equipment Service** — Manages farm equipment inventory. Lenders can list equipment (tractors, harvesters, etc.) with pricing. Handles equipment reservation via atomic DB updates.
> - **Booking Service** — Orchestrates the rental flow. When a renter books equipment, it kicks off the Saga by publishing a `ReserveEquipmentCommand` to Kafka.
> - **Payment Service** — Integrates with Razorpay for payment processing. Handles order creation, signature verification, and webhook processing.
> - **Maps Service** — Lightweight geocoding proxy that calls the LocationIQ external API.
> - **Ledger Service** — Tracks financial transactions and accounting records.
>
> **Infrastructure Services:**
> - **API Gateway** (Spring Cloud Gateway) — Single entry point for all client requests. Validates JWT tokens, extracts user claims, signs them with an HMAC, and forwards as custom headers to downstream services. Strips the original JWT before forwarding.
> - **Eureka Server** — Service discovery. All services register with Eureka, allowing Feign clients and the Gateway to dynamically resolve service locations.
>
> **Common Module** — A shared Maven module containing event DTOs (`BookingCreatedEvent`, `PaymentSuccessEvent`, etc.) used across services.
>
> **Communication Patterns:**
> - **Synchronous (REST/Feign)** — Used for user-facing API calls through the Gateway, and for internal calls like user-service → maps-service.
> - **Asynchronous (Kafka)** — Used for the booking-payment Saga workflow. All inter-service business events flow through Kafka topics.
>
> **Key Patterns:**
> - **Saga (Choreography)** — For distributed transaction management across booking, equipment, and payment.
> - **Transactional Outbox** — In equipment-service and payment-service, to guarantee atomicity between DB updates and event publishing.
> - **Database per service** — Each service has its own PostgreSQL database for loose coupling.

---

## Q2: Saga Pattern Deep Dive

### ❓ Question
> *"Explain the exact Saga pattern type you used (orchestration vs choreography), walk me through each step with exact Kafka topic names, and what are the compensating transactions when something fails?"*

### ✅ Ideal Answer

> I used the **Choreography-based Saga** pattern — there is no central orchestrator. Each service listens for events and reacts by producing the next event. A **sagaId** (UUID) is generated in the booking service and flows through every event to correlate the entire transaction.

### Saga Flow Diagram

```mermaid
sequenceDiagram
    participant R as Renter
    participant BS as Booking Service
    participant K as Kafka
    participant ES as Equipment Service
    participant PS as Payment Service

    R->>BS: POST /bookings
    BS->>BS: Save booking, generate sagaId
    BS->>K: reserve-equipment-command
    BS-->>R: Return bookingId instantly

    K->>ES: Consume ReserveEquipmentCommand

    alt Equipment Available
        ES->>ES: Atomic UPDATE reserveIfAvailable
        ES->>ES: Write to outbox_event table
        Note over ES: Outbox poller publishes
        ES->>K: equipment-reserved-event
        K->>BS: Consume EquipmentReservedEvent
        BS->>BS: Update booking status to Approved
        BS->>K: booking-created-event
        K->>PS: Consume BookingCreatedEvent
        PS->>PS: Create Payment with INITIATED status
        R->>PS: POST /payments/create-order
        PS->>PS: Create Razorpay order, set PENDING
        PS-->>R: Return orderId + key
        R->>PS: POST /payments/verify

        alt Payment Success
            PS->>PS: Verify HMAC signature OK
            PS->>PS: Set PAID + write outbox
            PS->>K: payment-success-event
            K->>BS: Consume PaymentSuccessEvent
            BS->>BS: Set paymentStatus PAID
        else Payment Failed
            PS->>PS: Signature mismatch
            PS->>PS: Set FAILED + write outbox
            PS->>K: payment-failed-event
            K->>BS: Consume PaymentFailedEvent
            BS->>BS: Set FAILED + Cancelled
        end

    else Equipment NOT Available
        ES->>ES: Write failure to outbox
        ES->>K: equipment-reservation-failed-event
        K->>BS: Consume FailedEvent
        BS->>BS: COMPENSATE - Set Cancelled
    end
```

### Kafka Topics Summary

| Step | Topic Name | Producer | Consumer |
|---|---|---|---|
| 1 | `reserve-equipment-command` | Booking Service | Equipment Service |
| 2a | `equipment-reserved-event` | Equipment Service (via Outbox) | Booking Service |
| 2b | `equipment-reservation-failed-event` | Equipment Service (via Outbox) | Booking Service |
| 3 | `booking-created-event` | Booking Service | Payment Service |
| 4a | `payment-success-event` | Payment Service (via Outbox) | Booking Service |
| 4b | `payment-failed-event` | Payment Service (via Outbox) | Booking Service |

### Compensating Transactions

| Failure Point | Compensation |
|---|---|
| Equipment not available | Booking status → `Cancelled` |
| Payment signature verification fails | Payment → `FAILED`, Booking → `paymentStatus: FAILED`, `bookingStatus: Cancelled` |
| Payment webhook reports failure | Webhook handler processes failure, updates payment status |
| ⚠️ **Gap**: Equipment un-reservation after payment failure | Currently **not implemented** — the equipment stays reserved. Should add an `UnreserveEquipmentCommand` as a compensating action. |

### SagaId Correlation

> The `sagaId` is a UUID generated in `createBooking()` and passed through **every event** in the chain:
> `ReserveEquipmentCommand.sagaId` → `EquipmentReservedEvent.sagaId` → `BookingCreatedEvent.sagaId` → `PaymentSuccessEvent.idempotencyKey`
>
> This allows any service to correlate an event back to the original booking, even across failures and retries. It's also used as the `idempotencyKey` in the payment service to prevent duplicate payment records.

---

## Q3: Outbox Pattern

### ❓ Question
> *"Why did you use the Outbox pattern instead of directly publishing to Kafka? How does it work end-to-end in your payment service? What happens if Kafka is down?"*

### ✅ Ideal Answer

### Part 1: Why Outbox?

> Without the Outbox, updating the database and publishing to Kafka are **two separate operations** — there's no atomicity between them. This is called the **dual-write problem**.
>
> **Example**: In the equipment service, when I reserve equipment I need to:
> 1. UPDATE the equipment record (set `available = false`)
> 2. PUBLISH an `EquipmentReservedEvent` to Kafka
>
> If step 1 succeeds but the app crashes before step 2, the equipment is reserved in the DB but no event is published — the booking service never knows, and the user's booking stays in `Pending` forever.
>
> With the Outbox pattern, instead of publishing directly to Kafka, I write the event to an `outbox_event` table **inside the same database transaction** as the business update. Either both the equipment reservation and the outbox row are saved, or neither is — guaranteed by the DB transaction. A separate scheduled poller then reads pending outbox rows and publishes them to Kafka.

### Part 2: End-to-End Flow (Payment Service)

```mermaid
sequenceDiagram
    participant C as Client
    participant PS as PaymentService
    participant DB as Payment DB
    participant OP as OutboxProducer
    participant K as Kafka
    participant BS as Booking Service

    C->>PS: POST /verify

    Note over PS,DB: BEGIN TRANSACTION
    PS->>PS: Compute HMAC-SHA256
    PS->>PS: Compare signatures
    PS->>DB: UPDATE payment status=PAID
    PS->>DB: INSERT outbox_event PENDING
    Note over PS,DB: COMMIT TRANSACTION

    PS-->>C: 200 OK

    Note over OP: Runs every 5 seconds
    OP->>DB: SELECT PENDING outbox events
    OP->>K: send payment-success-event

    alt Kafka Send Success
        K-->>OP: Ack
        OP->>DB: UPDATE outbox status=SENT
    else Kafka Send Fails
        Note over OP: Stays PENDING, retried next cycle
    end

    K->>BS: Consume PaymentSuccessEvent
    BS->>BS: Update paymentStatus=PAID
```

### Part 3: What If Kafka Is Down?

> **Nothing bad happens — that's the entire point of the Outbox pattern.**
>
> When the `OutboxProducer` (which runs every 5 seconds via `@Scheduled(fixedDelay=5000)`) tries to publish to Kafka and Kafka is down, the `kafkaTemplate.send()` returns a failed future. In the `whenComplete` callback, the `ex` parameter is non-null, so the outbox row's status **stays `PENDING`** — it's never changed to `SENT`.
>
> Five seconds later, the scheduler runs again, queries `findTop50ByStatusOrderByCreatedAt(PENDING)`, picks up the same rows, and retries. This continues automatically until Kafka recovers. No events are ever lost — they're durably stored in PostgreSQL.
>
> This is fundamentally different from publishing directly to Kafka, where a failure means the event is gone forever.

### Outbox Table Schema

```
outbox_event
├── id (BIGINT, auto-increment)
├── eventType (VARCHAR) — e.g., "Payment_Success", "Payment_Failed"
├── eventId (VARCHAR, unique) — UUID for deduplication
├── payload (JSONB) — serialized event data
├── aggregateType (VARCHAR) — e.g., "Payment"
├── aggregateId (BIGINT) — e.g., payment ID
├── status (ENUM) — PENDING | SENT
├── createdAt (TIMESTAMP)
└── publishedAt (TIMESTAMP, nullable)
```

---

## Q4: Security Architecture

### ❓ Question
> *"How does a request flow from the browser to a downstream service? How is JWT generated, validated, and forwarded? Why HMAC on forwarded headers instead of passing JWT? What does the GatewayAuthHeaderFilter do?"*

### ✅ Ideal Answer

### Security Flow Diagram

```mermaid
sequenceDiagram
    participant C as Client
    participant GW as API Gateway
    participant JWT as JwtUtil
    participant BS as Booking Service
    participant GAF as AuthHeaderFilter

    Note over C,GW: 1. LOGIN FLOW
    C->>GW: POST /auth/login
    GW->>GW: Route to User Service
    Note over GW: Validates credentials
    GW-->>C: JWT Token

    Note over C,BS: 2. AUTHENTICATED REQUEST
    C->>GW: GET /bookings with Bearer JWT

    Note over GW: Step A - BearerConverter
    GW->>GW: Extract token from Bearer prefix

    Note over GW: Step B - JWTAuthManager
    GW->>JWT: extractUsername - gets userId
    GW->>JWT: validateToken - check expiry
    GW->>JWT: extractClaims - get roles
    GW->>GW: Create authenticated principal

    Note over GW: Step C - AuthForwardingFilter
    GW->>GW: Build payload string
    GW->>GW: Compute HMAC-SHA256
    GW->>GW: Base64 encode signature
    GW->>GW: REMOVE Authorization header
    GW->>BS: Forward with X-Auth headers

    Note over BS: Step D - GatewayAuthHeaderFilter
    BS->>GAF: Intercept request
    GAF->>GAF: Read custom headers
    GAF->>GAF: Recompute HMAC
    GAF->>GAF: constantTimeEquals check
    GAF->>GAF: Create AuthenticationToken
    GAF->>GAF: Set SecurityContext
    BS->>BS: Process request
    Note over GAF: finally clearContext
```

### Part 1: JWT Token Generation

> When the user calls the login API, the user-service authenticates credentials, then `JwtUtil.generateToken(User user)` creates the JWT:
> - **Subject**: The user's numeric ID (`String.valueOf(user.getId())`) — not email or username
> - **Claims**: `roles` as a `List<String>` (e.g., `["ROLE_Renter"]`) and `email`
> - **Issued at**: Current timestamp
> - **Expiration**: Configurable via `jwt.expiration.ms` property
> - **Signing**: HMAC-SHA256 (`SignatureAlgorithm.HS256`) with a shared secret that must match the API Gateway's secret

### Part 2: Gateway Validation & Forwarding

> The API Gateway has a 3-step security pipeline:
>
> 1. **`BearerServerAuthenticationConverter`** — Extracts the raw JWT from the `Authorization: Bearer <token>` header and wraps it into a Spring `Authentication` object (credentials only, no principal yet).
>
> 2. **`JWTAuthenticationManager`** (implements `ReactiveAuthenticationManager`) — Validates the JWT: extracts the subject (userId), checks token expiry and signature integrity, extracts roles from claims. Creates a fully authenticated `UsernamePasswordAuthenticationToken` with authorities like `ROLE_Renter`.
>
> 3. **`AuthForwardingFilter`** (implements `GlobalFilter`) — Runs after authentication. Reads the authenticated principal from the Reactive SecurityContext, extracts the userId from the JWT, builds a payload string (`"user=123;roles=ROLE_Renter"`), computes an **HMAC-SHA256 signature** with a shared `internal.auth.secret`, and adds custom headers to the downstream request. **Crucially, it removes the original `Authorization` header** so the JWT never reaches downstream services.

### Part 3: Why HMAC Instead of Passing JWT?

> Three reasons:
>
> 1. **Trust boundary** — The HMAC signature **proves the headers came from the Gateway**, not from a rogue service or an attacker spoofing `X-Authenticated-User` headers. Only the Gateway and downstream services share the `internal.auth.secret`.
>
> 2. **Decoupling** — Downstream services don't need JWT libraries, the JWT secret, or any JWT parsing logic. They only verify a simple HMAC. If I switch auth mechanisms later (e.g., OAuth2, OIDC, API keys), I only change the Gateway — zero changes to downstream services.
>
> 3. **Reduced attack surface** — The Gateway strips the JWT (`h.remove(HttpHeaders.AUTHORIZATION)`), so if a downstream service is compromised, the attacker can't extract the JWT to impersonate the user across other services.

### Part 4: GatewayAuthHeaderFilter in Downstream Services

> Each downstream service (booking, equipment, payment) has a `GatewayAuthHeaderFilter` (a `jakarta.servlet.Filter`) that:
>
> 1. Reads the custom headers: `X-Authenticated-User`, `X-Authenticated-Roles`, `X-Auth-Signature`, `X-Authenticated-UserId`
> 2. Recomputes the HMAC: `payload = "user=" + user + ";roles=" + rolesHeader` with the same `internal.auth.secret`
> 3. Compares signatures using **`constantTimeEquals()`** — a timing-attack-safe comparison that XORs each byte and checks the accumulated result, preventing attackers from guessing the signature byte-by-byte
> 4. If valid, creates a `UsernamePasswordAuthenticationToken` with the extracted authorities and stores the `userId` in the authentication details map
> 5. Sets the `SecurityContext` for the request duration
> 6. In the `finally` block, **clears the SecurityContext** to prevent auth leaking to the next request on the same thread (important because Tomcat reuses threads)

---

## Q5: Razorpay Payment Integration

### ❓ Question
> *"Explain the complete payment lifecycle: What is the difference between `initiatePayment`, `createOrder`, and `verifyPayment`? How does signature verification work? Why both client verification AND webhooks?"*

### ✅ Ideal Answer

### Payment Lifecycle Diagram

```mermaid
stateDiagram-v2
    [*] --> INITIATED : initiatePayment
    INITIATED --> PENDING : createOrder
    PENDING --> PAID : verifyPayment OK
    PENDING --> FAILED : verifyPayment FAIL
    PENDING --> PAID : Webhook captured
    PENDING --> FAILED : Webhook failed
    PAID --> [*]
    FAILED --> [*]
```

### Part 1: Three Methods Explained

| Method | Triggered By | What It Does | Status Transition |
|---|---|---|---|
| `initiatePayment()` | Kafka consumer (`BookingCreatedEventConsumer`) — **not** the user | Creates a `Payment` record with amount, bookingId, payerId, lenderId. Uses `sagaId` as `idempotencyKey` to prevent duplicates. | `→ INITIATED` |
| `createOrder()` | User/client calls REST API with `bookingId` | Calls Razorpay API to create an order, stores `razorpayOrderId`. Has guards: already PAID → error; already has orderId → returns existing order. Converts amount to paise (`amount × 100`). | `INITIATED → PENDING` |
| `verifyPayment()` | User/client calls REST API after Razorpay checkout | Verifies HMAC-SHA256 signature. On success: saves paymentId + signature, publishes `PaymentSuccessEvent` via Outbox. On failure: publishes `PaymentFailedEvent` via Outbox. | `PENDING → PAID` or `PENDING → FAILED` |

### Part 2: Razorpay Signature Verification

> After the user completes payment on Razorpay's checkout page, Razorpay returns three values to the frontend: `razorpay_order_id`, `razorpay_payment_id`, and `razorpay_signature`.
>
> The frontend sends all three to my `verifyPayment` API. In the backend:
>
> 1. **Construct the payload**: `razorpay_order_id + "|" + razorpay_payment_id`
> 2. **Compute HMAC-SHA256**: Sign the payload with the **Razorpay API secret** (not the webhook secret)
> 3. **Hex-encode** the result using `Hex.encodeHexString()`
> 4. **Compare** with the `razorpay_signature` provided by the client
> 5. If match → payment is genuine (not tampered). If mismatch → reject.
>
> **Important**: This verification happens inside a `@Transactional` block. Both the payment status update AND the outbox event write happen atomically — ensuring no inconsistency between payment state and event publishing.

### Part 3: Why Both Client Verification AND Webhooks?

> **Client-side verification** (`verifyPayment` API) provides **instant feedback** to the user — they know immediately if their payment went through.
>
> **Webhooks** are the **source of truth** for the system. They are necessary because:
>
> 1. **Frontend crash**: If payment succeeds on Razorpay but the user's browser crashes, closes the tab, or loses network before calling `verifyPayment`, the backend never gets notified. The webhook still arrives because Razorpay sends it server-to-server.
>
> 2. **Razorpay retries**: Razorpay retries webhook delivery if your server doesn't respond with 200. This ensures eventual delivery.
>
> 3. **Idempotency**: My webhook handler checks `webhookEventRepository.existsById(eventId)` — if the same webhook arrives twice (Razorpay retry), it's ignored. If both client verification AND webhook arrive, the payment is already marked PAID, so the duplicate is a no-op.
>
> **Webhook security**: Uses a **different secret** (`webhook.secret.key`) from the API secret. The `WebHookController` verifies the `X-Razorpay-Signature` header using `HmacSigner.calculateHmac()` and compares with `MessageDigest.isEqual()` (timing-attack safe).
>
> **Strategy pattern for webhook events**: The `PaymentEventDispatcher` routes different webhook event types (`payment.authorized`, `payment.captured`, `payment.failed`) to dedicated handlers (`PaymentAuthorizedHandler`, `PaymentCapturedHandler`, `PaymentFailedHandler`) — following the Open/Closed principle.

---

## Q6: Debugging & Performance

### ❓ Question
> *"Your resume says you debugged high-latency booking flow caused by synchronous service coupling. What was the original design, how did you measure it, and what changed after Kafka?"*

### ✅ Ideal Answer

### Before vs After Diagram

```mermaid
graph LR
    subgraph before["BEFORE: Synchronous"]
        A1["createBooking"] --> B1["Save to DB ~20ms"]
        B1 --> C1["Feign Equipment ~300ms"]
        C1 --> D1["Feign Payment ~400ms"]
        D1 --> E1["Return ~700ms-1.2s"]
    end
```

```mermaid
graph LR
    subgraph after["AFTER: Asynchronous"]
        A2["createBooking"] --> B2["Save to DB ~20ms"]
        B2 --> C2["Publish Kafka ~10ms"]
        C2 --> D2["Return ~30-50ms"]
    end
```

### Part 1: The Original Synchronous Design

> Originally, when a user called `createBooking`, the booking service made a **synchronous Feign call** to the equipment service to reserve the equipment, waited for the response, then made another synchronous call to the payment service to initiate payment, waited again, and only then returned the booking ID to the user. The user's HTTP request was blocked for the total sum of all services' processing times:
>
> `T_total = T_booking_db + T_equipment_network + T_equipment_db + T_payment_network + T_payment_db`
>
> Under load, this got worse for three reasons:
> - **Thread pool exhaustion**: Each request held a Tomcat thread for the entire chain duration (~700ms+). With the default 200 threads, just 200 concurrent users would saturate the pool.
> - **Cascading failures**: If equipment service slowed down, booking service threads piled up waiting, causing booking service itself to become unresponsive — affecting ALL its endpoints.
> - **Tight coupling**: If equipment service was down entirely, booking service couldn't function at all — no graceful degradation.

### Part 2: How I Identified the Problem

> I added logging with timestamps at each stage of the booking flow — before and after each Feign call. I noticed the synchronous call to equipment service was taking 200-400ms per request, and the payment initiation added another 300-500ms. The total response time was ~700ms-1.2 seconds for a single request.
>
> I then did basic load testing with concurrent requests and saw response times spike to 3-5 seconds because the thread pool was getting saturated — each thread was blocked waiting for downstream calls. I confirmed the bottleneck was the synchronous coupling (not database queries) by checking individual service response times in isolation.

### Part 3: After Introducing Kafka

> After refactoring to Kafka, the `createBooking` API does only **two synchronous operations**:
> 1. Save the booking record to the database (status: Pending) — ~20ms
> 2. Publish a `ReserveEquipmentCommand` to Kafka — ~5-10ms
>
> It returns the booking ID immediately — **under 50ms total**.
>
> The entire equipment reservation, booking approval, and payment initiation happen **asynchronously** via Kafka events. The operations are still **sequential** (not parallel) — reserve → approve → initiate payment — but the user's request is **not blocked** waiting for them.
>
> The response time went from ~1 second (or much worse under load) to under 50ms, because the API only touches its own database and Kafka — no cross-service network calls.

---

# PART 2 — ADDITIONAL QUESTIONS (NOT YET ASKED)

---

## Q7: Failure Handling & Edge Cases

### ❓ Question
> *"What happens in these failure scenarios?*
> 1. *The user pays successfully on Razorpay, but your payment service crashes before saving. What happens to the money?*
> 2. *Two users try to book the same equipment at the exact same millisecond. How?*
> 3. *A Kafka consumer throws an exception processing an event. What happens to the message?"*

### ✅ Ideal Answer

### Part 1: Payment Service Crashes After Razorpay Payment

> The user's money is safe and will be reconciled. Here's why:
>
> Even if the payment service crashes after the user paid but before `verifyPayment` saves the result, the **Razorpay webhook** will fire. Razorpay sends webhooks server-to-server and **retries** if it doesn't get a 200 response. When the payment service comes back up, it will receive the webhook, verify the signature, and process the payment.
>
> If for some reason the webhook also fails (e.g., prolonged outage), the payment record already exists in `PENDING` state from the `createOrder` step. A manual reconciliation process or a scheduled job could query Razorpay's API to check the actual payment status and reconcile.
>
> The user's money is held by Razorpay until captured — it's not lost.

### Part 2: Concurrent Booking of Same Equipment

> My system handles this with an **atomic conditional UPDATE** in the equipment service:
>
> ```java
> int updated = equipmentRepository.reserveIfAvailable(equipmentId);
> return updated == 1;
> ```
>
> This translates to something like:
> ```sql
> UPDATE equipment SET available = false WHERE id = ? AND available = true
> ```
>
> At the database level, only **one** of the concurrent UPDATE statements will succeed (the one that acquires the row lock first). The other will see `available = false` and `updated` will return 0, meaning reservation failed.
>
> - The winning user gets `EquipmentReservedEvent` → booking approved
> - The losing user gets `EquipmentReservationFailedEvent` → booking cancelled
>
> This avoids the need for pessimistic locking or distributed locks — the database's row-level locking handles it natively.

### Part 3: Kafka Consumer Exception

> Looking at my `EquipmentReservationEventConsumer` code, I handle this in two ways:
>
> **For business exceptions** (e.g., booking not found, invalid state): The exception is caught in the try-catch block, logged as a "poison message," and `ack.acknowledge()` is called. The message is consumed and won't be retried — this prevents a poison pill from blocking the consumer forever.
>
> **For infrastructure exceptions** (e.g., database connection failure): If the exception escapes the catch block (or if `ack.acknowledge()` is not called), Kafka will **not commit the offset**. Since I'm using `MANUAL` acknowledgment mode, the message remains unconsumed and will be **redelivered** on the next poll. This provides automatic retry for transient failures.
>
> **Important**: My Kafka consumers use `Acknowledgment ack` with manual commit — this gives me control over exactly when a message is considered processed.

---

## Q8: Idempotency

### ❓ Question
> *"How do you ensure idempotency in your system? What happens if the same Kafka message is consumed twice?"*

### ✅ Ideal Answer

> Idempotency is handled at multiple levels:
>
> **1. Payment Service — `idempotencyKey` (sagaId)**
> ```java
> Optional<Payment> existing = paymentRepository.findByIdempotencyKey(event.getSagaId());
> if (existing.isPresent()) {
>     return existing.get().getId();  // No duplicate payment created
> }
> ```
> The `idempotencyKey` column has a **unique constraint** in the database, so even if the check is bypassed by a race condition, the DB will reject the duplicate insert.
>
> **2. Webhook Idempotency — `eventId`**
> ```java
> boolean isPresent = webhookEventRepository.existsById(eventId);
> if (isPresent) {
>     log.info("Already processed");
>     return;  // Skip duplicate
> }
> ```
> Razorpay sends an `x-razorpay-event-id` header with each webhook. I store this and check for duplicates.
>
> **3. Booking Status Guards**
> In `EquipmentReservationEventConsumer`, before processing an `EquipmentReservedEvent`:
> ```java
> if (existingBooking.getBookingStatus() != BookingStatus.Pending) {
>     ack.acknowledge();
>     return;  // Already processed — skip
> }
> ```
> This ensures that if the same event is consumed twice, the second processing is a no-op because the booking is no longer in `Pending` state.
>
> **4. Outbox EventId**
> Each outbox row has a unique `eventId` (UUID). Consumers could use this to deduplicate, though currently the business-level guards (status checks) handle it.

---

## Q9: Kafka Configuration & Consumer Design

### ❓ Question
> *"Explain your Kafka consumer configuration. Why did you use manual acknowledgment? What serializer/deserializer do you use? What is a consumer group?"*

### ✅ Ideal Answer

> **Manual Acknowledgment**: I use `AckMode.MANUAL` (configured in `KafkaConsumerConfig`). This means Kafka offsets are only committed when I explicitly call `ack.acknowledge()` — giving me control over when a message is considered "processed." If my consumer crashes before acknowledging, the message is redelivered. This is critical for at-least-once delivery guarantees.
>
> **Serialization Strategy**: I use a mixed approach:
> - **Producers**: Use `JsonSerializer` for the value (auto-serializes Java objects to JSON) and `StringSerializer` for the key (bookingId or equipmentId as string).
> - **Consumers**: Some use `JsonDeserializer` with a specific type (e.g., `BookingCreatedEvent.class`), while others use `StringDeserializer` and manually deserialize with `ObjectMapper`. The manual approach gives more control over error handling for malformed messages.
>
> **Consumer Groups**: Each service uses its own consumer group ID (e.g., `booking-service-group`, `payment-service-group`). This ensures each service gets its own copy of every message. Within a consumer group, Kafka distributes partitions across instances for load balancing — if I scale booking-service to 3 instances, each instance processes a subset of partitions.
>
> **Message Key**: I use `bookingId` or `equipmentId` as the Kafka message key. This ensures all events for the same booking/equipment go to the **same partition**, maintaining ordering per entity.

---

## Q10: Database Design

### ❓ Question
> *"Why database-per-service? What are the trade-offs? How do you handle cross-service queries?"*

### ✅ Ideal Answer

> **Why database-per-service**: Each microservice owns its data — this ensures **loose coupling**. I can change the booking service's schema without affecting the payment service. Each service can also choose the optimal database technology (though I use PostgreSQL for all currently).
>
> **Trade-offs**:
> - ✅ **Independent deployment**: Schema changes don't cascade
> - ✅ **Independent scaling**: Payment DB can be scaled separately from equipment DB
> - ✅ **Fault isolation**: If the payment DB goes down, the equipment service still works
> - ❌ **No cross-service JOINs**: I can't join bookings with payments in a single query
> - ❌ **Eventual consistency**: Data is consistent eventually, not immediately. After booking is created but before payment is initiated, the system is in an intermediate state.
> - ❌ **Distributed transactions**: I need the Saga pattern instead of simple ACID transactions
>
> **Cross-service queries**: I handle these in two ways:
> 1. **API composition at the Gateway level**: The `ReactiveRentalService` in the API Gateway uses `WebClient` to call multiple services in parallel (user-service + equipment-service) and combines the results into a `UserRentalDetailsDto`.
> 2. **Data duplication via events**: Critical fields (like `lenderId`) are carried in Kafka events so services don't need to query each other. For example, the `BookingCreatedEvent` carries `renterId`, `lenderId`, `equipmentId`, and `amount` — everything the payment service needs without calling booking or equipment service.

---

## Q11: Spring Cloud Gateway Internals

### ❓ Question
> *"Why did you choose Spring Cloud Gateway over Zuul or Nginx? How does routing work? Is your Gateway blocking or non-blocking?"*

### ✅ Ideal Answer

> **Why Spring Cloud Gateway**: It's built on **Project Reactor** and **Spring WebFlux**, making it fully **non-blocking and reactive**. Unlike Zuul 1 (which is blocking/servlet-based), the Gateway uses Netty under the hood and handles high concurrency with fewer threads. This is critical for a Gateway that must proxy all incoming requests.
>
> **Routing**: Routes are configured to forward requests to services registered in Eureka. For example, `/api/bookings/**` routes to the `booking-service` registered in Eureka. The Gateway uses Eureka's service registry for dynamic service discovery — no hardcoded URLs.
>
> **Non-blocking**: The entire Gateway pipeline is reactive:
> - `BearerServerAuthenticationConverter` → returns `Mono<Authentication>`
> - `JWTAuthenticationManager` → returns `Mono<Authentication>`
> - `AuthForwardingFilter` → returns `Mono<Void>`
>
> This means the Gateway never blocks threads while waiting for JWT validation or downstream responses.

---

## Q12: Role-Based Access Control (RBAC)

### ❓ Question
> *"How does RBAC work in your system? What roles exist and how do you enforce them?"*

### ✅ Ideal Answer

> **Roles**: The system has at least three roles: `Renter`, `Lender`, and `Admin`.
>
> **Enforcement** happens at two levels:
>
> 1. **API Gateway level**: The Gateway extracts roles from the JWT claims and includes them in the `X-Authenticated-Roles` header. The Gateway's `SecurityConfig` can restrict certain routes by role.
>
> 2. **Service level with `@PreAuthorize`**: Each service uses Spring Security's method-level authorization:
>    - `@PreAuthorize("hasRole('Renter')")` on `createBooking()` — only renters can book
>    - `@PreAuthorize("hasRole('Lender') or hasRole('Admin')")` on `saveEquipment()` — only lenders/admins can list equipment
>
> The `GatewayAuthHeaderFilter` in each service reconstructs the `SecurityContext` with the correct `ROLE_*` authorities from the HMAC-signed headers, so `@PreAuthorize` works correctly even though the service never sees the original JWT.
>
> **Role assignment**: Roles are stored in the `User` entity and included in the JWT at login time as a list claim.

---

## Q13: Why Choreography Over Orchestration?

### ❓ Question
> *"You chose Saga Choreography. What are the trade-offs vs Orchestration? When would you switch?"*

### ✅ Ideal Answer

> | Aspect | Choreography (My Choice) | Orchestration |
> |---|---|---|
> | **Coupling** | Services are loosely coupled — each only knows about its own events | Central orchestrator knows about all services |
> | **Single point of failure** | None — no central coordinator | Orchestrator is a SPOF |
> | **Complexity** | Simple for 3-4 services, but flow is harder to trace (spread across consumers) | Flow is visible in one place (orchestrator code) |
> | **Scalability** | Each service scales independently | Orchestrator can become a bottleneck |
> | **Debugging** | Harder — must follow events across services and Kafka topics | Easier — flow is centralized |
>
> **Why I chose choreography**: With only 3 services in the Saga (booking → equipment → payment) and a linear flow, choreography keeps it simple with no additional service to deploy and maintain. Each service reacts to events independently.
>
> **When I'd switch to orchestration**: If the Saga grew to 5+ services with conditional branching (e.g., "if premium user, skip payment approval" or "if international, add customs check"), choreography would become a tangled web of events. An orchestrator service would centralize the workflow logic and make it easier to reason about, test, and modify.

---

## Q14: What Would You Improve?

### ❓ Question
> *"If you had more time, what would you add or change in this system?"*

### ✅ Ideal Answer

> 1. **Equipment un-reservation on payment failure** — Currently, if payment fails after equipment is reserved, the equipment stays reserved forever. I'd add an `UnreserveEquipmentCommand` as a compensating transaction.
>
> 2. **Booking expiration** — If the user never calls `createOrder` after the booking is approved, the booking and equipment reservation should expire after a timeout (e.g., 15 minutes). I'd add a scheduled job or use Kafka delayed messages.
>
> 3. **Dead Letter Topics (DLT)** — For poison messages that repeatedly fail consumer processing, I'd configure Kafka Dead Letter Topics instead of just logging and acknowledging.
>
> 4. **Circuit Breaker** — Add Resilience4j circuit breakers on the Feign calls (user-service → maps-service, user-service → equipment-service) to handle downstream service failures gracefully.
>
> 5. **Distributed Tracing** — Add Zipkin or Jaeger with Spring Cloud Sleuth to trace requests across services and Kafka events using the sagaId as correlation ID.
>
> 6. **CQRS for read queries** — Separate read and write models. For example, the API Gateway's `ReactiveRentalService` currently makes multiple API calls to assemble a read view. A dedicated read model (materialized view) updated by events would be faster.
>
> 7. **Containerization** — Dockerize all services with Docker Compose for local development and Kubernetes manifests for production deployment.
>
> 8. **Testing** — Add integration tests using Testcontainers (for Kafka and PostgreSQL) and contract tests using Spring Cloud Contract.

---

## Q15: Explain the Outbox Table & Topic Resolution

### ❓ Question
> *"How does your Outbox producer know which Kafka topic to publish to? Show me the flow."*

### ✅ Ideal Answer

> The Outbox producer uses a **topic resolution function** based on the `eventType` field stored in the outbox row:
>
> ```java
> // OutboxProducer.java (Payment Service)
> private String resolveTopic(Outbox outbox) {
>     return switch (outbox.getEventType()) {
>         case "Payment_Success" → "payment-success-event";
>         case "Payment_Failed"  → "payment-failed-event";
>         default → throw new IllegalStateException("Unknown event type");
>     };
> }
> ```
>
> The equipment service has a similar resolution using an `EventType` enum:
> - `EQUIPMENT_RESERVED` → `"equipment-reserved-event"`
> - `EQUIPMENT_RESERVATION_FAILED` → `"equipment-reservation-failed-event"`
>
> The `OutboxUtil` serializes the event payload to JSON using `ObjectMapper`, writes it to the `outbox_event` table with the event type, and the `@Scheduled` poller reads pending rows, resolves the correct topic, and publishes.
>
> The message key is the `aggregateId` (payment ID or equipment ID), which ensures all events for the same entity go to the same Kafka partition, maintaining ordering.

---

## 🔑 Quick-Reference Cheat Sheet

### Services & Ports
| Service | Role |
|---|---|
| Eureka Server | Service Discovery |
| API Gateway | JWT validation, routing, HMAC header forwarding |
| User Service | Registration, login (JWT), profile |
| Equipment Service | CRUD, reservation (atomic) |
| Booking Service | Saga initiator, booking lifecycle |
| Payment Service | Razorpay integration, outbox events |
| Maps Service | Geocoding via LocationIQ |
| Ledger Service | Financial records |

### Key Design Patterns
| Pattern | Where Used | Why |
|---|---|---|
| Saga (Choreography) | Booking → Equipment → Payment | Distributed transaction without 2PC |
| Transactional Outbox | Equipment + Payment services | Atomic DB update + event publish |
| HMAC-signed headers | Gateway → downstream | Trust boundary, decoupling |
| Strategy pattern | Webhook event dispatcher | Open/Closed principle for event handlers |
| Database per service | All services | Loose coupling, independent scaling |
| Idempotency keys | Payment (sagaId), Webhook (eventId) | Exactly-once semantics |

### Kafka Topics
| Topic | Direction |
|---|---|
| `reserve-equipment-command` | Booking → Equipment |
| `equipment-reserved-event` | Equipment → Booking |
| `equipment-reservation-failed-event` | Equipment → Booking |
| `booking-created-event` | Booking → Payment |
| `payment-success-event` | Payment → Booking |
| `payment-failed-event` | Payment → Booking |

---

> [!TIP]
> **Interview Strategy**: Always start with the high-level architecture (services + communication), then zoom into the specific area they ask about. Use exact topic names, class names, and annotations — it proves you built it. When discussing patterns (Outbox, Saga), explain the **problem it solves** before the implementation.

> [!IMPORTANT]
> **Biggest Weaknesses to Prepare For**:
> 1. Equipment un-reservation gap (acknowledge it, explain how you'd fix it)
> 2. No distributed tracing (mention you'd add Zipkin/Jaeger)
> 3. Limited error handling on some consumers
> 4. No booking expiration timeout

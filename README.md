# GiggleGo — Digital Wellness & Offline Rewards Platform

> **Less scrolling. More doing. Real achievements. Real rewards.**

GiggleGo provides **three strictly separated applications** with independent sign-in flows, isolated routes, and database-enforced role-based access control:

- **Application A — GiggleGo Kids (`/#/kids`)**: Child-only, age-adaptive app with zero parent or admin navigation. Automatically adapts between **Little Explorers (4–6)**, **Adventure Seekers (7–10)**, and **Challenge Masters (11–14)** based on the parent-controlled child age.
- **Application B — GiggleGo Parent (`/#/parent`)**: Parent portal for child profiles, single-use 6-character pairing codes, screen-time & app restriction policies, private proof-photo review, atomic task approval & GiggleCoins crediting, gift redemption approval, subscriptions, and support tickets.
- **Application C — GiggleGo Admin (`/#/admin`)**: Authorized operations console for product inventory, coin pricing, order fulfillment, courier tracking, atomic refunds, mission catalog CRUD, support tickets, and immutable security audit logs.

## First-Time Testing Flow

1. Open `/#/admin`, sign in with the authorized admin Google account, and click **Seed default catalog** to populate **16 offline missions** (across all 8 categories) and **8 gift products**.
2. Open `/#/parent`, sign in as a parent, add a child profile (try age 5, 9, or 13 to preview each age tier), and click **Generate pairing code**.
3. Open `/#/kids` (e.g., in a second browser profile or incognito window with a child Google account), sign in, and enter the 6-character pairing code.
4. Submit proof for a mission (with optional private photo compression), return to **Parent App → Approvals** to inspect the private photo and approve it (atomically credits coins + appends immutable ledger entry).
5. In **Kids App → Gift Shop**, request a gift. Approve it in **Parent App → Wallet & Gifts** (atomically debits coins + decrements product stock + reserves inventory). Process and dispatch it in **Admin Console → Fulfillment**.

## External Integrations Requiring Production Credentials

The following integrations are intentionally transparent and **not** simulated as live:

- **Subscription Payments**: Add Stripe or Google Play Billing server webhooks to charge live cards and sync verified renewal states into `/families/{parentId}/subscriptions/current`.
- **Courier Delivery Tracking**: Connect a carrier aggregator (e.g., EasyPost, ShipEngine, or regional courier API) to push automated tracking updates into `/orders/{orderId}`.
- **Android Enterprise Device Owner Blocking**: Strong non-bypassable app blocking on Android requires provisioning a factory-reset child device with a signed Device Policy Controller (DPC) in **Device Owner** mode. Unmanaged devices operate in usage-monitoring and reminder mode using `UsageStatsManager` after explicit user consent.

## Security & Privacy Safeguards

- Strict role separation enforced in `firestore.rules` (default-deny catch-all).
- Children can **never** read parent subscriptions, notifications, admin consoles, audit logs, or other children's data.
- Children can **never** self-approve submissions, alter coin balances, write ledger entries, change their own age, or approve gift orders.
- Task proof photos are compressed client-side and stored in private `/families/{parentId}/children/{childId}/proofs/{submissionId}` documents accessible only to the linked parent, submitting child, and admin, with a one-click **Delete photo** workflow for privacy/consent withdrawal.
- All coin credits, redemptions, stock reservations, and refunds execute inside atomic Firestore transactions with deterministic idempotency IDs.

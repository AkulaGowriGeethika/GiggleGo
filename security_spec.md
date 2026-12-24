# GiggleGo Security Specification (Phase 0)

## Core Data Invariants
1. **Strict Role Separation**: Users can never self-assign `ADMIN` role. Only verified email matching the bootstrapped admin account or an existing `/admins/{uid}` record grants admin privileges.
2. **Parent-Child Isolation**: A parent can access only children, policies, usage logs, submissions, proof photos, ledger entries, notifications, and orders belonging to their `parentId`.
3. **Zero Child Privilege Escalation**: A child linked via `/childLinks/{childUid}` can never read/write `/families/{parentId}/subscriptions`, `/notifications`, `/admins`, `/auditLogs`, or other children's records.
4. **No Self-Approval / No Wallet Tampering**: A child can only create submissions with `status: 'PENDING'` and orders with `status: 'REQUESTED_BY_CHILD'`. Only the linked parent can approve submissions, credit coins, write `walletLedger` entries, or approve redemptions.
5. **Private Photo Evidence**: Proof photos in `/families/{parentId}/children/{childId}/proofs/{submissionId}` are readable only by the linked parent, the submitting child, or an admin.
6. **Temporal & Schema Integrity**: Every create/update validates keys (`hasAll`/`hasOnly` or `affectedKeys().hasOnly`), types, size caps, regex IDs, and `request.time`.

## Adversarial Test Cases ("Dirty Dozen")
1. Child creates `/users/{uid}` with `role: 'ADMIN'` -> DENIED.
2. Child updates `/families/{p}/children/{c}` to increase `coinBalance` -> DENIED.
3. Child creates `/families/{p}/children/{c}/submissions/{s}` with `status: 'APPROVED'` -> DENIED.
4. Child updates `/families/{p}/children/{c}/submissions/{s}` to set `status: 'APPROVED'` -> DENIED.
5. Child writes a credit entry in `walletLedger` -> DENIED.
6. Child reads `/families/{p}/subscriptions/current` -> DENIED.
7. Child updates `/families/{p}/children/{c}/policies/current` to remove restrictions -> DENIED.
8. Child updates `/orders/{o}` to set `status: 'PARENT_APPROVED'` -> DENIED.
9. Unlinked Parent reads another parent's `/families/{otherP}/children/{c}/proofs/{s}` -> DENIED.
10. Parent writes to `/missions/{m}` or changes `/products/{p}.priceCoins` -> DENIED.
11. Unverified email spoofing the admin email reads `/auditLogs` -> DENIED.
12. Any user injects a 2KB invalid document ID or shadow field `isVerified: true` -> DENIED.

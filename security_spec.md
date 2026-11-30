# BloxForge Security Specification

## 1. Data Invariants
1. **Identity Integrity**: Every user-owned document (`users_public`, `users_private`, `games`, `votes`, `proposals`, `chat_messages`, `friendships`, `trades`, `moderation_reports`, `cloud_assets`, `encrypted_backups`, `sync_checkpoints`) must match `request.auth.uid` on its creator/owner/requester field during creation.
2. **PII Isolation**: User email addresses and private backup metadata live strictly in `users_private/{userId}` and are never readable by other players.
3. **Immutable Ownership & Timestamps**: `creatorId`, `ownerId`, `senderId`, `requesterId`, and `createdAt` cannot be modified after creation. Server time (`request.time`) is enforced on `createdAt` and `updatedAt`.
4. **Vote Uniqueness & Atomic Counting**: A user may cast at most one vote per game at `/games/{gameId}/votes/{uid}`. Incrementing `votesCount` on `/games/{gameId}` requires an atomic batch containing the voter's vote document (`existsAfter`).
5. **Trade Escrow Terminal Lock**: Once a trade reaches `completed` or `cancelled`, neither participant can alter its items, values, or confirmation flags.
6. **Admin Role Isolation**: Only verified admins (`admins/{uid}` or verified bootstrap admin email) may quarantine games, moderate chat messages, or resolve moderation reports. Users cannot self-grant entries in `/admins`.

## 2. Dirty Dozen Adversarial Test Payloads
1. **Shadow Field Injection on Profile**: `{ uid: "u1", displayName: "Dev", level: 1, xp: 0, bloxCoins: 100, badges: [], syncRevision: 1, activePlatform: "Web", isAdmin: true }` -> Rejected by `hasOnly()`.
2. **Identity Spoofing on Game Create**: Creating a game with `creatorId: "victim_uid"` while authenticated as `"attacker_uid"` -> Rejected by `incoming().creatorId == request.auth.uid`.
3. **ID Poisoning**: Document ID of 200 characters or containing `/` or `$` -> Rejected by `isValidId()`.
4. **Client Timestamp Tampering**: `createdAt: Timestamp.fromDate(new Date("2020-01-01"))` -> Rejected by `incoming().createdAt == request.time`.
5. **Privilege Escalation in `/admins`**: Authenticated non-admin attempting `setDoc(doc(db, "admins", uid), { role: "admin" })` -> Rejected (`allow write: if false`).
6. **PII Scraping**: Non-owner calling `getDoc(doc(db, "users_private", "otherUid"))` -> Rejected (`isOwner` check).
7. **Unverified Email Write**: Auth token with `email_verified: false` attempting write -> Rejected by `isVerified()`.
8. **Fake Vote Inflation**: Updating `games/{gameId}.votesCount` by `+100` without a batched `/votes/{uid}` document -> Rejected (`votesCount == existing().votesCount + 1` and `existsAfter`).
9. **Post-Completion Trade Tampering**: Modifying `offeredValue` on a trade whose `status == "completed"` -> Rejected by terminal state lock.
10. **Friend Request Impersonation**: Creating a friendship with `status: "accepted"` immediately or `requesterId != auth.uid` -> Rejected.
11. **Encrypted Backup Snooping**: Non-owner listing `encrypted_backups` -> Rejected (`resource.data.ownerId == request.auth.uid`).
12. **Blanket List Query**: Unbounded list query on `games` returning `draft` or `quarantined` games belonging to other creators -> Rejected (`visibility == "published"` check on `resource.data`).

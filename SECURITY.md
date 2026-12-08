# Security policy

CredSeal exists to stop forged credentials, so a security weakness in it is a weakness in every
certificate it has signed. Thank you for reporting one responsibly.

## Reporting a vulnerability

Please **do not open a public issue**. Use GitHub's
[private vulnerability reporting](../../security/advisories/new) on this repository instead, with:

- what an attacker can do, and against whom (issuer, recipient, verifier, platform operator);
- the steps or a proof of concept against a local stack (`docker compose up`);
- the version or commit you tested.

You will get an acknowledgement within a few days. Fixes for confirmed issues are released as soon
as practical, and reporters are credited in the changelog unless they prefer otherwise.

## Supported versions

Only the latest release receives security fixes.

## In scope

Examples of what matters most:

- forging, altering or replaying a credential so that it verifies as **Authentic**;
- making a revoked, expired or suspended-issuer credential verify as valid;
- reading or using another institution's signing keys, credentials, recipients or API keys;
- breaking the transparency ledger's hash chain without `/v1/ledger/verify` noticing;
- server-side request forgery through DID or status-list URLs inside uploaded credentials;
- authentication or authorisation bypass in the console or API.

## Security model in brief

| Area                 | Protection                                                                                                              |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Credential integrity | W3C Data Integrity `eddsa-jcs-2022` (Ed25519 over JCS-canonical JSON); any change to any field breaks the signature     |
| Issuer identity      | `did:web` DID documents; revoked keys stay listed but lose `assertionMethod`                                            |
| Revocation           | Signed W3C Bitstring Status List, checked on every verification                                                         |
| Signing keys         | Ed25519 secret keys encrypted at rest with AES-256-GCM under `KEY_ENCRYPTION_KEY`                                       |
| Passwords            | scrypt with per-user salt; constant-time comparison; sign-in timing equalised for unknown accounts                      |
| API keys             | Shown once, stored as an HMAC; scoped (`credentials:issue`, `credentials:read`, `credentials:revoke`, `templates:read`) |
| Recipient privacy    | E-mail addresses are salted SHA-256 hashes inside credentials; uploaded credential files are verified in the browser    |
| Outbound requests    | HTTPS only, no redirects, size and time limits, DNS-rebinding-safe block of private and metadata addresses              |
| Audit                | Per-organisation activity log, and a public hash-chained ledger of issuance, revocation, key and trust events           |
| Web                  | Strict Content Security Policy, `frame-ancestors 'none'`, rate limits on verification, sign-in and registration         |

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for details.

## Operating CredSeal securely

- Generate secrets with `pnpm env:init`; never reuse the example values (the API refuses them in production).
- **Back up `KEY_ENCRYPTION_KEY`** separately from the database. Without it no stored signing key can be used.
- Serve CredSeal over HTTPS on the origin you set as `PUBLIC_URL`; `did:web` resolution requires HTTPS.
- Turn off `VITE_DEMO_ACCOUNTS` and `SEED_DEMO_DATA` for real deployments.
- Keep `ISSUER_APPROVAL_REQUIRED=true` and check each institution's registration before verifying it.
- If a signing key may have leaked, revoke it in **Settings → Signing keys** with _re-sign_ enabled.

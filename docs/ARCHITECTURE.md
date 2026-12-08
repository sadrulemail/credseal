# CredSeal architecture

This document explains how CredSeal issues and verifies credentials, where trust comes from, and
why the main design decisions were made. For setup and usage, see the [README](../README.md).

## Components

```mermaid
flowchart LR
    subgraph Browser
        SPA["Web app<br/>React 19"]
        CoreB["@credseal/core<br/>(verifier)"]
    end
    subgraph Server
        NGINX["nginx<br/>static files + proxy"]
        API["API<br/>Fastify 5"]
        CoreS["@credseal/core<br/>(signer + verifier)"]
        DB[("PostgreSQL<br/>or PGlite")]
    end
    SPA --> NGINX
    NGINX -->|"/v1, /issuers/*/did.json,<br/>/docs, /healthz"| API
    API --> CoreS
    API --> DB
    SPA --> CoreB
    CoreB -.->|"fetches DID documents and<br/>status lists itself"| NGINX
```

| Part            | Responsibility                                                                                                                                                                                                                                                                                                          |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/core` | Pure, isomorphic TypeScript with no I/O: JCS canonicalisation, Ed25519 (via `@noble/curves`), `eddsa-jcs-2022` proofs, `did:web` and `did:key`, Bitstring Status Lists, the credential builder, the verifier, verification codes, ledger hashing and CSV parsing. The same verifier runs in the API and in the browser. |
| `apps/api`      | Fastify REST API: accounts, organisations, templates, issuance, revocation, key management, the transparency ledger, statistics and the OpenAPI reference. Every request is validated with zod.                                                                                                                         |
| `apps/web`      | React single-page app with public pages (verify, result, directory, ledger) and the issuer console. Console routes are code-split.                                                                                                                                                                                      |
| `docker/`       | nginx configuration: serves the app, proxies the API, and sets the security headers.                                                                                                                                                                                                                                    |

## Data model

| Table                 | Holds                                                                                                                                                                                                       |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `organizations`       | Institutions (university, college, training centre, certification body, and so on, plus the operator's own `platform` organisation): profile, `did:web`, review status (`pending`, `verified`, `suspended`) |
| `users`               | Accounts: scrypt password hash, role (`admin`, `issuer`, `viewer`), session version                                                                                                                         |
| `signing_keys`        | Ed25519 key pairs per organisation; the secret key is AES-256-GCM encrypted. Status is `active`, `retired` or `revoked`                                                                                     |
| `templates`           | Credential definitions (achievement type, description, criteria, validity period) and certificate design                                                                                                    |
| `credentials`         | The signed credential document, verification code, status-list index and revocation state                                                                                                                   |
| `batches`             | Bulk issuance runs                                                                                                                                                                                          |
| `status_lists`        | One Bitstring Status List series per organisation                                                                                                                                                           |
| `verification_events` | One row per verification: method (`qr`, `link`, `code`, `api`) and verdict. No IP addresses or personal data                                                                                                |
| `ledger`              | The public hash-chained transparency log                                                                                                                                                                    |
| `audit_log`           | Per-organisation activity log                                                                                                                                                                               |
| `api_keys`            | HMAC of each API key, with its scopes                                                                                                                                                                       |

Migrations are append-only and run at start-up (`apps/api/src/db/schema.ts`). Development uses
[PGlite](https://pglite.dev), which is PostgreSQL compiled to WebAssembly. Production uses
PostgreSQL through `pg`, and the same SQL runs on both.

## Issuance

1. The template and recipient fields are validated. A batch is validated in full before anything
   is signed.
2. Within one database transaction:
   - **Status-list indexes** are allocated at random from the issuer's current list.
   - **The credential is built** as an Open Badges 3.0 `OpenBadgeCredential` on the W3C VC 2.0
     data model. It contains the achievement, result, completion date, validity period and a
     `BitstringStatusListEntry`. The recipient's e-mail address is stored only as a salted
     SHA-256 hash in an `IdentityObject`.
   - **It is signed** with the organisation's active Ed25519 key, as an `eddsa-jcs-2022`
     `DataIntegrityProof`:
     - canonicalise the proof options and the document with JCS (RFC 8785);
     - hash each one separately with SHA-256;
     - sign the two hashes concatenated.
   - **The credential and a ledger entry are stored.** The ledger entry commits to the SHA-256 of
     the signed document.
3. The response carries a 12-symbol verification code and the verification URL, which is also what
   the QR code encodes.

### Verification codes

Codes such as `Z3HB-XK4K-RCC9` use Crockford base32: 11 random symbols (55 bits) and one check
symbol.

- Typed input is normalised: case, spaces and dashes are ignored, `O` is read as `0`, and `I` or
  `L` as `1`.
- The weighted check symbol catches any single-symbol typo before a lookup is made.
- A code is only a lookup key. Authenticity always comes from the signature, never from knowing a code.

## Verification

The verifier is in `packages/core/src/verify.ts` and has three injected dependencies: DID
resolution, status-list fetching and the issuer trust lookup.

| #   | Check           | Result                                                                                                                                                   |
| --- | --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Format          | Fails if the document is not a VC with an `eddsa-jcs-2022` Data Integrity proof                                                                          |
| 2   | Signature       | Fails if the DID cannot be resolved, the key is not in `assertionMethod`, or the Ed25519 signature doesn't match the canonical document                  |
| 3   | Issuer identity | Warns if the issuer DID is unknown to this platform or registered but not yet verified. Fails if the issuer is suspended                                 |
| 4   | Status          | Fails if the credential's bit is set in the issuer's signed status list (revoked or suspended). Warns if the list cannot be fetched, decoded or verified |
| 5   | Validity        | Fails before `validFrom` or after `validUntil`                                                                                                           |

The verdict is decided in this order: `invalid` (signature or format), then `untrusted`
(suspended issuer), then `revoked` / `suspended`, then `expired` / `not_yet_valid`, and finally
`verified`.

### Two verifiers, one result

The verification page checks every credential **twice**:

- **On the server** (`GET /v1/verify/{code}`). This also records an anonymous verification
  event for the issuer's dashboard.
- **In the browser**, with the same core library. The browser fetches the issuer's DID document
  and status list itself, from the URLs inside the credential. It asks the platform only whether
  the issuer is a verified institution (`/v1/trust`).

If the server were compromised or wrong, the browser's independent result would disagree with
it. The page reports the browser check as "Independently re-verified…". This is why the Content
Security Policy allows `connect-src https:`.

Uploaded credential files are verified **in the browser only**, so the file never leaves the
verifier's device. For integrations, the API also offers `POST /v1/verify`.

## Issuer identity: `did:web`

Each organisation's identifier is `did:web:{host}:issuers:{slug}`, and its DID document is served at
`{PUBLIC_URL}/issuers/{slug}/did.json`. The document lists every key the organisation has used,
as a `Multikey`:

- **Active and retired keys** are listed under `assertionMethod`. Credentials signed before a
  routine rotation therefore stay valid.
- **Revoked keys** stay listed, so verifiers can explain the failure, but are removed from
  `assertionMethod`. Every signature they made stops verifying.

Revoking a key with **re-sign** enabled signs each of its active credentials again with a fresh
key. The verification code and URL stay the same, and each re-signature is recorded in the ledger
as `credential.resigned`.

> The DID is derived from `PUBLIC_URL`. Changing the public URL after issuing therefore breaks
> every existing credential. Set it once, to an HTTPS origin you will control long-term.

## Revocation: Bitstring Status List

Each organisation has a series of signed `BitstringStatusListCredential`s, each of 131,072 bits:
the specification's minimum size for herd privacy.

- Indexes are assigned at random.
- A list is filled to at most half before a new one is opened, so an index reveals nothing about
  issue order.
- Revoking sets the bit and re-signs the list, in the same transaction as the credential update.
- Verifiers fetch the whole list; there is no per-credential status endpoint.

## Transparency ledger

These events are appended to a public log:

- issuance (`credential.issued`), re-signature (`credential.resigned`) and revocation
  (`credential.revoked`);
- key creation (`key.created`) and key revocation (`key.revoked`);
- issuer registration (`issuer.registered`) and issuer review (`issuer.verified`, `issuer.suspended`,
  `issuer.pending`).

Each entry's hash is:

```text
hash = SHA-256( JCS({ seq, type, subject, issuer, payloadHash, createdAt, prevHash }) )
```

Each entry commits to the previous entry's hash, starting from a genesis hash of 64 zeros.
Appends are serialised with a transaction-scoped PostgreSQL advisory lock. Editing, deleting,
reordering or back-dating any entry breaks every hash after it. `GET /v1/ledger/verify`
recomputes the whole chain, and anyone can do the same with the entries from `GET /v1/ledger`.

The ledger proves that the platform's history has not been rewritten. It is not a blockchain and
does not need to be one: integrity comes from the hash chain, and authenticity from the issuers'
signatures.

## Security design

### Secrets

`KEY_ENCRYPTION_KEY` is a 32-byte master key. HKDF-SHA256 derives two separate keys from it:

- one encrypts signing keys (AES-256-GCM, random 96-bit IV per key);
- one hashes API keys (HMAC-SHA256).

The process won't start with invalid secrets, and in production it refuses the example values.

### Authentication

- **Passwords** are hashed with scrypt, using a per-user salt. Sign-in for an unknown e-mail
  address still checks a dummy hash, so response times don't reveal which accounts exist.
- **Sessions** are short-lived JWTs. Every request re-reads the account, so these take effect at
  once: deactivation, role changes, password changes and "sign out everywhere" (which bumps the
  session version).
- **API keys** (`csk_…`) are shown once and limited to explicit scopes. They are refused on any
  endpoint that has no API-key scope.

### Authorisation

- Every query is scoped to the caller's organisation.
- Viewers can only read.
- Issuers can also issue credentials.
- Administrators can also revoke, and manage the team, signing keys, profile and API keys.
- Members of the platform organisation review issuers.
- With `ISSUER_APPROVAL_REQUIRED=true`, a pending or suspended organisation cannot issue.

### Outbound requests

Verifying an uploaded credential means fetching URLs that the credential itself names.
`apps/api/src/lib/outbound.ts` limits this:

- HTTPS only, and redirects are not followed;
- size and time limits on every response;
- the address check runs inside the socket's own DNS lookup. It refuses loopback, private, CGNAT,
  link-local (cloud metadata), multicast, reserved and documentation ranges. Because the address
  checked is the address connected to, DNS rebinding can't slip through.

### Web

- Strict Content Security Policy with `frame-ancestors 'none'` and no inline scripts.
- Rate limits on verification, sign-in and registration.
- Request-size limits and schema validation on every route.
- Unexpected errors return a generic message; the details go only to the server log.

### Privacy

- Credentials hold a salted hash of the recipient's e-mail address, not the address.
- Verification events store only the method and the verdict.
- Status lists are fetched whole, so no check identifies one credential.

## Design decisions

| Decision                                                      | Why                                                                                                                                    |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| W3C VC 2.0 + Open Badges 3.0 rather than a proprietary format | Credentials outlive vendors: any conforming verifier or wallet can check them, and the recipient owns a portable file                  |
| `eddsa-jcs-2022` rather than JSON-LD canonicalisation (RDFC)  | JCS is simple and deterministic, and needs no remote JSON-LD contexts at verification time, while the proofs remain W3C Data Integrity |
| Ed25519                                                       | Small keys and signatures, fast, deterministic and widely implemented                                                                  |
| `did:web` rather than a blockchain DID                        | Institutions already have domains, and resolution is plain HTTPS with nothing to pay for or run                                        |
| Hash-chained ledger rather than a blockchain                  | Tamper evidence for the platform's history without the cost, latency or energy of a public chain                                       |
| Isomorphic core library                                       | One verifier implementation, tested once, running in both the API and the browser                                                      |
| PGlite in development                                         | `pnpm dev` works with nothing to install, while production stays on PostgreSQL                                                         |

## Testing

- **`packages/core/test/conformance.test.ts`**: the W3C `eddsa-jcs-2022` test vector. It decodes
  the published key pair, reproduces the published canonical hashes, and produces and verifies
  the exact published `proofValue`.
- **`packages/core/test/core.test.ts`**: RFC 8785 canonicalisation, base58, tamper detection,
  `did:web` key rules, status-list encoding, the Open Badges credential shape, verification-code
  typo detection, CSV parsing and formula-injection escaping, and ledger tamper detection.
- **`apps/api/test/lifecycle.test.ts`**: the HTTP API end to end, against an in-memory PGlite.
  - issuer onboarding and review;
  - issuance, and verification both by code and as a browser would;
  - forged and tampered credentials;
  - batches, search and CSV export;
  - expiry, revocation, key rotation, and revoke-with-re-sign;
  - API key scopes, organisation isolation and session termination;
  - suspended issuers;
  - ledger integrity.
- **`apps/web/src/lib/*.test.ts`**: CSV import mapping and the sharing helpers.

Run all of it with `pnpm check`.

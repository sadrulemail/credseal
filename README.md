<div align="center">

<img src="apps/web/public/favicon.svg" width="84" height="84" alt="CredSeal logo" />

# CredSeal

**Tamper-evident digital certificates that anyone can verify in seconds.**

Issue degrees, professional certifications and training credentials as signed
[W3C Verifiable Credentials](https://www.w3.org/TR/vc-data-model-2.0/) with a QR code.
An employer scans the code and sees at once whether a certificate is authentic, revoked, expired or forged.

[![License: MIT](https://img.shields.io/badge/license-MIT-0f766e.svg)](LICENSE)
[![W3C VC 2.0](https://img.shields.io/badge/W3C-Verifiable%20Credentials%202.0-005a9c.svg)](https://www.w3.org/TR/vc-data-model-2.0/)
[![Open Badges 3.0](https://img.shields.io/badge/1EdTech-Open%20Badges%203.0-6d28d9.svg)](https://www.imsglobal.org/spec/ob/v3p0/)
[![eddsa-jcs-2022](https://img.shields.io/badge/proof-eddsa--jcs--2022-b45309.svg)](https://www.w3.org/TR/vc-di-eddsa/)
[![Node.js 22](https://img.shields.io/badge/node-%E2%89%A522.13-339933.svg?logo=node.js&logoColor=white)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6.svg?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Docker](https://img.shields.io/badge/docker-compose-2496ed.svg?logo=docker&logoColor=white)](docker-compose.yml)

[Why CredSeal](#why-credseal) · [Features](#features) · [Quick start](#quick-start) ·
[How it works](#how-it-works) · [API](#api) · [Deployment](#deployment) · [Architecture](docs/ARCHITECTURE.md)

<br />

<img src="docs/screenshots/verify-desktop.png" alt="Verification page: an authentic Bachelor of Science certificate with the five checks that passed" width="900" />

</div>

---

## Why CredSeal

Paper and PDF certificates are easy to forge, and checking one usually means e-mailing a
registrar and waiting days for a reply. CredSeal makes every certificate a **digitally signed
credential** with a QR code and a short verification code printed on it:

- **Forgery is detectable.** Each credential is signed with the institution's Ed25519 key. Changing
  a single character (a name, a grade, a date) breaks the signature, and the verifier says so.
- **Verification takes seconds and needs no account.** Scan the QR code with a phone camera, type
  the code at `/verify`, or upload the credential file.
- **Revocation is instant.** A revoked or expired certificate shows as such the next time
  anyone checks it, even on a printout that still looks genuine.
- **You don't have to take CredSeal's word for it.** The browser re-checks the signature itself,
  against the issuer's published key and revocation list. Credentials are open standards
  (W3C VC 2.0 and Open Badges 3.0), so any conforming verifier or wallet can check them too.
- **Issuers are vetted.** New institutions are reviewed by the platform operator before they can
  issue, and a suspended issuer's credentials stop verifying as trusted.

### Who it's for

| Who                                              | What they get                                                                                                  |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| 🎓 **Universities and colleges**                 | Degrees and diplomas, issued one at a time or for a whole graduating class from a CSV file                     |
| 🏅 **Training centres and certification bodies** | Professional certifications with expiry dates, scores and learner IDs; integrate from your LMS through the API |
| 💼 **Employers and HR teams**                    | Check a candidate's certificate in seconds, from a phone, with no sign-up                                      |
| 🧑‍🎓 **Recipients**                                | A verification page to share, a PDF to print, the signed file to keep, and one-click "Add to LinkedIn"         |

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/landing.png" alt="Landing page" /><br /><sub><b>Landing page:</b> verify by code, scan a QR code or upload a file</sub></td>
    <td width="50%"><img src="docs/screenshots/verify-tampered.png" alt="A tampered credential rejected as not authentic" /><br /><sub><b>Tampered file rejected:</b> the degree was edited after signing, so the signature check fails</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/dashboard.png" alt="Issuer dashboard" /><br /><sub><b>Issuer dashboard:</b> issuance and verification activity, and how people verify</sub></td>
    <td><img src="docs/screenshots/issue.png" alt="Issue a credential with a live certificate preview" /><br /><sub><b>Issue a credential</b> with a live preview of the certificate</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/bulk-issue.png" alt="Bulk issue from CSV with row validation" /><br /><sub><b>Bulk issue from CSV:</b> every row is checked before anything is signed</sub></td>
    <td><img src="docs/screenshots/template-editor.png" alt="Certificate template editor" /><br /><sub><b>Template editor:</b> three layouts, accent colour, signatories and live preview</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/credential-detail.png" alt="Credential detail page in the console" /><br /><sub><b>Credential detail:</b> sharing, QR download, verification history and revocation</sub></td>
    <td><img src="docs/screenshots/ledger.png" alt="Public transparency ledger" /><br /><sub><b>Transparency ledger:</b> a public hash chain of every issuance, revocation and key change</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/admin-review.png" alt="Platform administrator reviewing issuers" /><br /><sub><b>Issuer review:</b> the platform operator verifies or suspends institutions</sub></td>
    <td><img src="docs/screenshots/signing-keys.png" alt="Signing key management" /><br /><sub><b>Signing keys:</b> rotate, or revoke a leaked key and re-sign everything it signed</sub></td>
  </tr>
</table>

<p align="center">
  <img src="docs/screenshots/verify-phone.png" alt="Authentic certification verified on a phone" width="260" />
  &nbsp;&nbsp;&nbsp;
  <img src="docs/screenshots/verify-revoked.png" alt="Revoked degree verified on a phone" width="260" />
  <br />
  <sub>What an employer sees after scanning the QR code: an authentic certification, and a degree the university revoked</sub>
</p>

## Features

**For issuers (universities, training centres)**

- Issue single credentials, or **bulk issue from CSV** (up to 2,000 per batch by default). Headers
  are matched loosely, dates are accepted as `2026-06-30` or `30/06/2026`, and a batch is
  all-or-nothing, so it never goes out half-done.
- **Certificate templates** with classic, modern and minimal layouts, your logo, an accent colour,
  up to three signatories, a validity period (for example 24 months), criteria, credits and field of study.
- Every certificate carries a **QR code**, a short **verification code** (`Z3HB-XK4K-RCC9`) and a
  **fingerprint** of the signed document, and prints cleanly to PDF.
- **Revocation** with a reason (issued in error, superseded, misconduct and so on). It shows
  instantly on the public verification page.
- **Dashboard**: issuance and verification activity, verification methods (QR, link, code, API)
  and what verifiers saw.
- **Team roles**: administrator, issuer and read-only viewer. Plus an organisation **activity
  log** and CSV export with verification links for mail merge.
- **Signing key management**: rotate keys, or revoke a compromised key and automatically re-sign
  every credential it signed.
- **API keys** with scopes (`credentials:issue`, `credentials:read`, `credentials:revoke`,
  `templates:read`) for student information systems and LMS integrations.

**For verifiers (employers, admissions, HR)**

- Verify by **QR scan** (in the browser, using the phone camera), **typed code** (case-insensitive
  and forgiving of `O`/`0` mix-ups; a check symbol catches typos), **link**, or **uploaded JSON file**.
- A clear verdict with **each check explained**: format, signature, issuer identity, revocation
  and validity period.
- **Independent re-verification in the browser**, against the issuer's `did:web` document and
  status list, so the result doesn't rest on the server's word.
- A public **directory of verified issuers** and a public **transparency ledger**.

**For recipients**

- A shareable verification page, PDF download, the signed credential file (`.json`), "Add to
  LinkedIn" and copy-link.
- E-mail addresses are stored inside credentials only as **salted hashes**.

**For the platform operator**

- **Issuer onboarding and review**: institutions register, and the operator verifies, suspends or
  reinstates them, with notes.
- Platform-wide totals, rate limits, strict security headers, health checks and an OpenAPI
  reference at `/docs`.

## Quick start

### Docker (recommended)

Requires Docker with Compose v2, and Node.js only for the one-off secret generator.

```bash
git clone https://github.com/sadrulemail/credseal.git
cd credseal
node scripts/init-env.mjs        # creates .env with random secrets (never overwrites an existing one)
docker compose up --build
```

Open **http://localhost:8280**. The stack runs PostgreSQL 17, the API and an nginx front end
serving the web app. The demo data set is loaded on first start.

> Port 8280 already in use? Set `WEB_HOST_PORT` and `STACK_PUBLIC_URL` in `.env`. Credentials embed
> their verification URL, so start from an empty database (`docker compose down -v`) after
> changing the public URL.

### Local development

Requires **Node.js 22.13+** and **pnpm 10** (`corepack enable`).

```bash
pnpm install
pnpm env:init                    # .env with random secrets
pnpm dev                         # API on :4200, web app on http://localhost:5273
```

Development uses an embedded [PGlite](https://pglite.dev) database, so no PostgreSQL install is
needed. Delete `apps/api/data/` to start again from scratch.

### Demo accounts

Every demo account uses the password **`Demo-Password-2026`**. The sign-in page also has one-click buttons for them.

| Account                         | Organisation                                       | Role                   |
| ------------------------------- | -------------------------------------------------- | ---------------------- |
| `registrar@northbridge.example` | Northbridge University (verified)                  | Administrator          |
| `officer@northbridge.example`   | Northbridge University                             | Issuer                 |
| `auditor@northbridge.example`   | Northbridge University                             | Viewer (read-only)     |
| `admin@apexcloud.example`       | Apex Cloud Academy, a training centre (verified)   | Administrator          |
| `admin@meridian.example`        | Meridian Institute of Technology (awaiting review) | Administrator          |
| `admin@credseal.example`        | CredSeal platform                                  | Platform administrator |

The demo also includes **Swiftcert Online Academy**, a suspended issuer: its credentials verify
as _Issuer not trusted_.

**Try forging a certificate:** open any credential's verification page, choose
_Download credential (.json)_, change the grade in a text editor, and upload the file at
`/verify`. The verdict will be **Not authentic**.

## How it works

### Issuing

```mermaid
sequenceDiagram
    autonumber
    actor Registrar
    participant Web as Web console
    participant API as CredSeal API
    participant DB as PostgreSQL
    Registrar->>Web: Fill in recipient, or upload a CSV
    Web->>API: POST /v1/credentials (template + recipient)
    API->>API: Build a W3C VC 2.0 / Open Badges 3.0 credential<br/>with a status-list entry and a salted e-mail hash
    API->>API: Sign with the institution's Ed25519 key<br/>(eddsa-jcs-2022 Data Integrity proof)
    API->>DB: Store the credential and append a<br/>hash-chained ledger entry (one transaction)
    API-->>Web: Verification code, link and QR code
    Web-->>Registrar: Printable certificate and shareable link
```

### Verifying

```mermaid
sequenceDiagram
    autonumber
    actor Employer
    participant Browser
    participant API as CredSeal API
    participant Issuer as Issuer's did:web<br/>and status list
    Employer->>Browser: Scan the QR code on the certificate
    Browser->>API: GET /v1/verify/{code}
    API->>Issuer: Resolve signing key, read revocation bit
    API-->>Browser: Signed credential and verification report
    Browser->>Issuer: Fetch the DID document and status list itself
    Browser->>Browser: Re-verify the signature and status independently
    Browser-->>Employer: Authentic / Revoked / Expired / Not authentic
```

### What the verifier checks

| Check                 | Passes when                                                                                                                      |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| **Credential format** | The document is a W3C Verifiable Credential with an `eddsa-jcs-2022` Data Integrity proof                                        |
| **Issuer signature**  | The Ed25519 signature over the JCS-canonical document is valid for a key the issuer's DID document lists under `assertionMethod` |
| **Issuer identity**   | The issuer DID belongs to an institution this platform has verified (pending issuers warn, suspended issuers fail)               |
| **Revocation status** | The credential's bit in the issuer's signed Bitstring Status List is not set                                                     |
| **Validity period**   | Today falls between `validFrom` and `validUntil`                                                                                 |

### Verdicts

| Verdict         | Shown as                    | Meaning                                                                         |
| --------------- | --------------------------- | ------------------------------------------------------------------------------- |
| `verified`      | **Authentic credential**    | Every check passed                                                              |
| `invalid`       | **Not authentic**           | Signature or format check failed: forged, edited, or signed with an unknown key |
| `revoked`       | **Revoked by the issuer**   | The institution withdrew it; the reason and date are shown                      |
| `suspended`     | **Suspended by the issuer** | Temporarily on hold (status-list suspension)                                    |
| `expired`       | **Expired**                 | Past its `validUntil` date                                                      |
| `not_yet_valid` | **Not yet valid**           | Its `validFrom` is in the future                                                |
| `untrusted`     | **Issuer not trusted**      | Signature is fine, but the platform has suspended the issuer                    |

### Standards

| Standard                                                                              | Used for                                                                                                                                       |
| ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| [W3C Verifiable Credentials Data Model 2.0](https://www.w3.org/TR/vc-data-model-2.0/) | The credential document                                                                                                                        |
| [1EdTech Open Badges 3.0](https://www.imsglobal.org/spec/ob/v3p0/)                    | `OpenBadgeCredential`, achievement types, results and hashed identifiers                                                                       |
| [W3C Data Integrity EdDSA, `eddsa-jcs-2022`](https://www.w3.org/TR/vc-di-eddsa/)      | Signatures (Ed25519 over [RFC 8785](https://www.rfc-editor.org/rfc/rfc8785) JCS canonical JSON). The W3C test vector is part of the test suite |
| [`did:web`](https://w3c-ccg.github.io/did-method-web/)                                | Issuer identity and public keys, published at `/issuers/{slug}/did.json`                                                                       |
| [W3C Bitstring Status List 1.0](https://www.w3.org/TR/vc-bitstring-status-list/)      | Privacy-preserving revocation: a verifier fetches the issuer's whole signed list instead of asking about one credential                        |

<details>
<summary><b>Example: a signed credential issued by CredSeal</b></summary>

```json
{
  "@context": [
    "https://www.w3.org/ns/credentials/v2",
    "https://purl.imsglobal.org/spec/ob/v3p0/context-3.0.3.json"
  ],
  "id": "https://certs.example.edu/v/Z3HBXK4KRCC9",
  "type": ["VerifiableCredential", "OpenBadgeCredential"],
  "name": "Bachelor of Science in Computer Science and Engineering",
  "issuer": {
    "id": "did:web:certs.example.edu:issuers:northbridge",
    "type": ["Profile"],
    "name": "Northbridge University",
    "url": "https://northbridge.example"
  },
  "validFrom": "2026-07-15T00:00:00Z",
  "credentialSubject": {
    "type": ["AchievementSubject"],
    "name": "Farhan Kabir",
    "identifier": [
      {
        "type": "IdentityObject",
        "identityType": "emailAddress",
        "hashed": true,
        "salt": "erkqh2o_Pa6_eild",
        "identityHash": "sha256$23190b2dede8d04b12964850a055d1d77c83c399ea8aa0d708709ac02a6d1cba"
      },
      {
        "type": "IdentityObject",
        "identityType": "studentId",
        "hashed": false,
        "identityHash": "NBU-2022-1022"
      }
    ],
    "achievement": {
      "id": "https://certs.example.edu/v1/achievements/8acaf7de-c9ee-44c3-ae0a-e0297e570857",
      "type": ["Achievement"],
      "achievementType": "BachelorDegree",
      "name": "Bachelor of Science in Computer Science and Engineering",
      "description": "Four-year undergraduate degree (160 credits) accredited by the Institution of Engineers.",
      "criteria": {
        "narrative": "Completed all 160 credit hours with a CGPA of at least 2.50 and a supervised capstone project."
      },
      "fieldOfStudy": "Computer Science and Engineering",
      "creditsAvailable": 160
    },
    "result": [{ "type": ["Result"], "value": "CGPA 3.42 / 4.00" }],
    "activityEndDate": "2026-07-01T00:00:00Z"
  },
  "credentialStatus": {
    "id": "https://certs.example.edu/v1/status-lists/northbridge/1#56679",
    "type": "BitstringStatusListEntry",
    "statusPurpose": "revocation",
    "statusListIndex": "56679",
    "statusListCredential": "https://certs.example.edu/v1/status-lists/northbridge/1"
  },
  "credentialSchema": [
    {
      "id": "https://purl.imsglobal.org/spec/ob/v3p0/schema/json/ob_v3p0_achievementcredential_schema.json",
      "type": "1EdTechJsonSchemaValidator2019"
    }
  ],
  "proof": {
    "type": "DataIntegrityProof",
    "cryptosuite": "eddsa-jcs-2022",
    "created": "2026-12-08T03:51:10Z",
    "verificationMethod": "did:web:certs.example.edu:issuers:northbridge#key-1",
    "proofPurpose": "assertionMethod",
    "proofValue": "z2spkTawoSKS4iS64wMyVQheUAyeucJG3EGgZjwXer8T27zo8fMcLSMsrCjQpHyS71bzZpYY6kwn4ULNnpmyRx6Hc"
  }
}
```

The example uses `certs.example.edu` as the public URL, so its proof won't verify. A credential
from your own instance will.

</details>

## API

The full OpenAPI reference is served at **`/docs`** (for example http://localhost:8280/docs).
Public endpoints need no authentication. Console endpoints take a bearer token, which is either a
session token from `POST /v1/auth/login` or an organisation API key (`csk_…`, created under
**Settings → API keys**). The examples below use [`jq`](https://jqlang.org).

```bash
BASE=http://localhost:8280
TOKEN=$(curl -s $BASE/v1/auth/login -H 'content-type: application/json' \
  -d '{"email":"registrar@northbridge.example","password":"Demo-Password-2026"}' | jq -r .token)
TEMPLATE=$(curl -s $BASE/v1/templates -H "authorization: Bearer $TOKEN" | jq -r '.[0].id')
```

**Issue a credential**

```bash
curl -s $BASE/v1/credentials -H "authorization: Bearer $TOKEN" -H 'content-type: application/json' -d '{
  "templateId": "'$TEMPLATE'",
  "recipient": {
    "name": "Nusrat Jahan Chowdhury",
    "email": "nusrat@example.com",
    "learnerId": "NBU-2022-0118",
    "grade": "CGPA 3.86 / 4.00",
    "completedOn": "2026-06-30"
  }
}'
# → 201 { "id": "…", "code": "7K2M9QXD4TPA", "formattedCode": "7K2M-9QXD-4TPA",
#         "verifyUrl": "http://localhost:8280/v/7K2M9QXD4TPA", "status": "active", … }
```

**Issue a batch** (all or nothing): `POST /v1/credentials/batch` with
`{ "templateId": "…", "name": "Class of 2026", "recipients": [ … ] }`.

**Verify by code** (what a QR scan opens; any case, with or without dashes):

```bash
curl -s $BASE/v1/verify/7K2M-9QXD-4TPA | jq '.report.verdict, .report.checks[].label'
```

**Verify a credential file** from any `did:web` or `did:key` issuer:

```bash
curl -s $BASE/v1/verify -H 'content-type: application/json' -d "{\"credential\": $(cat credential.json)}" \
  | jq .verdict
```

**Revoke** (`reason`: `issued_in_error`, `superseded`, `academic_misconduct`, `requirements_not_met` or `other`; optional `note`):

```bash
curl -s $BASE/v1/credentials/$ID/revoke -H "authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' -d '{"reason":"issued_in_error"}'
```

<details>
<summary><b>All endpoints</b></summary>

| Area                | Endpoints                                                                                                                                                                                                                    |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public verification | `GET /v1/verify/{code}` · `POST /v1/verify` · `GET /v1/credentials/{code}/qr.svg`                                                                                                                                            |
| Public trust data   | `GET /issuers/{slug}/did.json` · `GET /v1/status-lists/{slug}/{seq}` · `GET /v1/achievements/{id}` · `GET /v1/issuers` · `GET /v1/issuers/{slug}/logo` · `GET /v1/trust?did=`                                                |
| Transparency ledger | `GET /v1/ledger` · `GET /v1/ledger/verify`                                                                                                                                                                                   |
| Auth                | `POST /v1/auth/register` · `POST /v1/auth/login` · `GET /v1/auth/me` · `POST /v1/auth/password` · `POST /v1/auth/logout-everywhere`                                                                                          |
| Credentials         | `GET /v1/dashboard` · `GET /v1/credentials` · `GET /v1/credentials/export.csv` · `POST /v1/credentials` · `POST /v1/credentials/batch` · `GET /v1/batches` · `GET /v1/credentials/{id}` · `POST /v1/credentials/{id}/revoke` |
| Templates           | `GET /v1/templates` · `GET /v1/templates/{id}` · `POST /v1/templates` · `PUT /v1/templates/{id}` · `POST /v1/templates/{id}/archive`                                                                                         |
| Organisation        | `GET, PATCH /v1/organization` · `PUT /v1/organization/logo` · `GET /v1/organization/keys` · `POST /v1/organization/keys/rotate` · `POST /v1/organization/keys/{id}/revoke` · `GET /v1/activity`                              |
| Team and API keys   | `GET, POST /v1/team` · `PATCH /v1/team/{id}` · `GET, POST /v1/api-keys` · `DELETE /v1/api-keys/{id}`                                                                                                                         |
| Platform operator   | `GET /v1/admin/overview` · `GET /v1/admin/organizations` · `POST /v1/admin/organizations/{id}/review`                                                                                                                        |
| Operations          | `GET /v1/meta` · `GET /healthz` · `GET /docs`                                                                                                                                                                                |

</details>

## Security

| Area                 | Protection                                                                                                      |
| -------------------- | --------------------------------------------------------------------------------------------------------------- |
| Credential integrity | Ed25519 Data Integrity proofs over canonical JSON: any edit to any field breaks the signature                   |
| Signing keys         | Encrypted at rest with AES-256-GCM under `KEY_ENCRYPTION_KEY`; rotation and revoke-and-re-sign                  |
| Revocation           | Signed Bitstring Status List, checked on every verification                                                     |
| Audit trail          | Organisation activity log, and a public hash-chained ledger that anyone can recompute at `/v1/ledger/verify`    |
| Accounts             | scrypt password hashes, role-based access, scoped API keys stored as HMACs, sessions revoked on password change |
| Recipient privacy    | Salted e-mail hashes in credentials; uploaded credential files are verified in the browser                      |
| Network              | SSRF-safe outbound fetching for DID documents and status lists (HTTPS only, private addresses blocked)          |
| Web                  | Strict Content Security Policy, `frame-ancestors 'none'`, rate limits on verification, sign-in and registration |

Please report vulnerabilities privately: see [SECURITY.md](SECURITY.md).

## Configuration

The API reads `.env` from the repository root and refuses to start if anything is invalid.
In production it also refuses the example secrets.

| Variable                                     | Default                          | Description                                                                                             |
| -------------------------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `JWT_SECRET`                                 | _(required)_                     | Signs session tokens; at least 32 characters                                                            |
| `KEY_ENCRYPTION_KEY`                         | _(required)_                     | 32-byte hex key that encrypts issuer signing keys. **Back it up**                                       |
| `PUBLIC_URL`                                 | `http://localhost:5273`          | The origin people open. Signed into every credential, DID and status-list URL, so set it before issuing |
| `DATABASE_URL`                               | _(empty)_                        | PostgreSQL connection string; empty uses embedded PGlite (development only)                             |
| `PGLITE_DATA_DIR`                            | `./data/pglite`                  | PGlite data directory                                                                                   |
| `CORS_ORIGINS`                               | `http://localhost:5273`          | Browser origins allowed to call the authenticated API                                                   |
| `TRUST_PROXY`                                | `false`                          | Set `true` behind a reverse proxy that sets `X-Forwarded-For`                                           |
| `ISSUER_APPROVAL_REQUIRED`                   | `true`                           | New institutions must be verified before they can issue                                                 |
| `MAX_BATCH_SIZE`                             | `2000`                           | Most recipients in one batch                                                                            |
| `RATE_LIMIT_VERIFY` / `_LOGIN` / `_REGISTER` | `60` / `10` / `5`                | Per client IP, per minute (registrations: per hour)                                                     |
| `OUTBOUND_ALLOW_PRIVATE_NETWORKS`            | `false`                          | Allow fetching DIDs from private networks (development only)                                            |
| `JWT_TTL`                                    | `8h`                             | Session lifetime                                                                                        |
| `LOG_LEVEL`                                  | `info`                           | `fatal` … `trace`, or `silent`                                                                          |
| `SEED_DEMO_DATA`                             | `false`                          | Load the demo data set into an empty database                                                           |
| `VITE_DEMO_ACCOUNTS`                         | —                                | Web build: show one-click demo sign-in buttons                                                          |
| `WEB_HOST_PORT` / `STACK_PUBLIC_URL`         | `8280` / `http://localhost:8280` | Docker Compose: host port and public URL                                                                |

## Deployment

The provided `Dockerfile` builds two small images (the API on Node 22, and the web app on
unprivileged nginx, which also proxies the API), and `docker-compose.yml` runs them with
PostgreSQL. Before you go live:

1. **Set `PUBLIC_URL` to your final HTTPS origin before issuing anything.** It is signed into
   every credential, and `did:web` resolution requires HTTPS.
2. Generate fresh secrets (`node scripts/init-env.mjs`) and **back up `KEY_ENCRYPTION_KEY`**
   separately from database backups. Without it, no stored signing key can be used.
3. Set `SEED_DEMO_DATA=false` and `VITE_DEMO_ACCOUNTS=false`.
4. Terminate TLS at your load balancer or reverse proxy and set `TRUST_PROXY=true`.
5. Keep `ISSUER_APPROVAL_REQUIRED=true`, and check each institution's registration and
   accreditation before you verify it.
6. Back up PostgreSQL. Credentials, keys, status lists and the ledger all live there.

## Project structure

```
credseal/
├── packages/core/        Isomorphic TypeScript, used by the API and the browser
│   └── src/              JCS canonicalisation, eddsa-jcs-2022 proofs, did:web, status lists,
│                         credential builder, verifier, verification codes, ledger hashing, CSV
├── apps/api/             Fastify 5 REST API
│   ├── src/routes/       Public, auth, credentials, templates, organisation, admin
│   ├── src/services/     Issuance, verification, keys, status lists, ledger, audit, stats
│   ├── src/db/           PostgreSQL / PGlite client and migrations
│   └── test/             End-to-end lifecycle tests against an in-memory database
├── apps/web/             React 19 single-page app (Vite, Tailwind CSS 4, TanStack Query)
│   ├── src/pages/        Landing, verify, result, directory, ledger, sign-in, register
│   └── src/pages/console Dashboard, credentials, issue, bulk issue, templates, settings, admin
├── docker/               nginx configuration and security headers
├── docs/                 Architecture notes and screenshots
├── Dockerfile            Multi-stage build: api and web targets
└── docker-compose.yml    PostgreSQL + API + web
```

## Development

```bash
pnpm dev            # API and web app with hot reload
pnpm check          # Prettier, ESLint, TypeScript and every test suite
pnpm build          # production builds
pnpm seed           # load the demo data set into an empty database
```

The test suites cover the cryptography (including the W3C `eddsa-jcs-2022` test vector), the
verifier's verdicts, the complete issue → verify → tamper → revoke → re-sign lifecycle through
the HTTP API, CSV import and recipient privacy. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Roadmap

Ideas under consideration, not yet built:

- E-mail delivery of credentials to recipients (today: CSV export with links for mail merge)
- Wallet issuance over OpenID for Verifiable Credential Issuance (OID4VCI)
- Single sign-on (SAML / OIDC) for institution staff
- Webhooks for issuance, revocation and verification events
- Server-side PDF rendering and multi-language certificates
- Transcript credentials with course-level results (Comprehensive Learner Record)

## Contributing

Bug reports, standards feedback and pull requests are welcome. Please read
[CONTRIBUTING.md](CONTRIBUTING.md) first, and report security issues privately as described in
[SECURITY.md](SECURITY.md). Release notes are in [CHANGELOG.md](CHANGELOG.md).

## License

[MIT](LICENSE) © 2026 Sadrul Alom

# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [1.0.0] - 2026-12-08

First release.

### Added

- **Issuing**: credential templates with three certificate designs (classic, modern, minimal),
  accent colours, up to three signatories and default validity; single issuance with a live
  preview; all-or-nothing bulk issuance from CSV with row-level validation and a downloadable
  list of verification codes; REST API with scoped API keys.
- **Credentials**: W3C Verifiable Credentials 2.0 / 1EdTech Open Badges 3.0 documents signed with
  W3C Data Integrity `eddsa-jcs-2022`; salted e-mail hashes; 12-character check-digit verification
  codes; QR codes; printable A4 certificates; JSON download; "Add to LinkedIn".
- **Verification**: by QR scan (phone camera), link, typed code or uploaded JSON file. Five checks
  (structure, signature, issuer, status, validity) and seven verdicts. The browser re-runs the
  checks itself; uploaded files never leave the device.
- **Revocation**: signed W3C Bitstring Status Lists, with reasons and internal notes.
- **Issuer identity**: one `did:web` DID per institution, key rotation, and key revocation that
  can re-sign every genuine credential with a new key.
- **Trust**: issuer registration with platform review (verify, suspend, return to review); a
  public directory of verified issuers; suspended issuers' credentials verify as untrusted.
- **Transparency ledger**: public hash-chained log of issuance, revocation, key and trust events,
  verifiable in the browser.
- **Console**: dashboard with 30-day activity, credential search and CSV export, team roles
  (administrator, issuer, viewer), activity log.
- **Operations**: Docker images and compose stack (PostgreSQL, API, nginx), embedded PGlite for
  development, demo data set, OpenAPI documentation at `/docs`.

[1.0.0]: ../../releases/tag/v1.0.0

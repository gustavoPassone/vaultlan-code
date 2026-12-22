# Security Policy

## Reporting a Vulnerability

Because VaultLAN handles local-network communication, device pairing, clipboard data, file transfers, and notification handling, please **do not report security vulnerabilities in public GitHub issues or pull requests**.

Instead, submit a private report through GitHub Private Vulnerability Reporting:

- **Report URL:** https://github.com/gustavoPassone/vaultlan-code/security/advisories/new

Please include:

1. A clear description of the issue and its potential impact.
2. The affected component (`apps/desktop`, `apps/android`, `apps/web`, or protocol spec).
3. Steps to reproduce, proof of concept, or relevant logs (with personal data removed).
4. Any suggested remediation, if known.

We aim to acknowledge reports within 72 hours and provide updates as investigation and fixes progress.

## Scope

In scope:

- `apps/desktop` (Tauri v2 Rust backend and React frontend)
- `apps/android` (network engine, pairing/crypto, foreground service, and permissions handling)
- `apps/web` (API routes, `/studio` authentication, HTML sanitization, media uploads, and D1 queries)
- `docs/PROTOCOL_SPEC.md` (protocol design or cryptographic weaknesses)

Out of scope:

- Issues requiring physical access to an already-unlocked, trusted device
- Missing features or general hardening suggestions without a demonstrable security impact
- Third-party infrastructure outages outside this repository

## Supported Versions

Security fixes are applied to the latest state of the `main` branch and the newest tagged release.

## Responsible Disclosure

Please avoid accessing or modifying other users' data, disrupting production services, or publicly disclosing a vulnerability before a fix is available.

# Changelog

All notable changes to this project are documented in this file. The format is
based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this
project adheres to [Semantic Versioning](https://semver.org/).

## [0.5.0] - 2027-01-01

### Added

- `useWebAuthn().completeSignup(name?)` — register the passkey once the email of a passwordless signup is verified.
- `useMFA().trust(trust)` — answer the "trust this browser" step of a 2FA login (`MFA_TRUST_ENABLED`), which could not be completed before.
- `AllauthRequestError` exposes `reauthenticationRequired` and `flows`, to tell a re-authentication request from an ended session.
- Signup methods accept extra keys, for a backend with a custom signup form.
- Types: the `verify_phone`, `password_reset_by_code` and `reauthenticate_by_code` flows, flow `recipients`, and the `password_reset` authentication method.

### Fixed

- `useWebAuthn().signup()` returns the validation errors, or the pending `verify_email` flow, instead of throwing an unrelated 409.
- `usePassword().change()` refreshes the session, so `useAuth` reports a logout done by the backend (`ACCOUNT_LOGOUT_ON_PASSWORD_CHANGE`).

## [0.4.0] - 2026-12-28

### Added

- Configurable, ordered CSRF cookie names on `AllauthProvider`, supporting
  secure production names such as `__Secure-csrftoken` with a development
  `csrftoken` fallback.

### Changed

- **Breaking:** Node.js 22 is now the minimum supported version, declared in
  `engines`. This matters if you import the library during server-side
  rendering or in tests; browser usage is unaffected.
- Upgraded `@simplewebauthn/browser` from 13 to 14, which also requires Node.js
  22. The `useWebAuthn` API and browser behavior are unchanged.

### Fixed

- A CSRF cookie whose value is not valid percent-encoding is now ignored
  instead of making every mutating request throw.

### Security

- `useSocialAuth().redirectToProvider()` removes its hidden form from the DOM
  right after submitting it, so the CSRF token no longer lingers in the page if
  the navigation is cancelled.

## [0.3.0] - 2026-07-03

### Added

- Login by code: `useAuth().requestLoginCode(email)`, `confirmLoginCode(code)` and `resendLoginCode()`.
- `useEmails().resendVerification()` — resend the pending signup verification email (requires `ACCOUNT_EMAIL_VERIFICATION_SUPPORTS_RESEND = True` on the backend).
- Passkey management: `useWebAuthn().rename(id, name)` and `remove(ids)`.
- Passwordless signup: `useWebAuthn().signup(data, name?)` runs the full passkey signup ceremony.
- Playground: login-by-code form and a resend button on the verify-email panel, both covered by e2e scenarios.

## [0.2.0] - 2026-07-02

### Added

- `useMFA().authenticate(code)` and `useMFA().reauthenticate(code)` — complete the 2FA login flow (TOTP or recovery code).
- Documentation site (guides and full hook reference) deployed to GitHub Pages.
- Playwright e2e suite driving the playground against the real django-allauth backend in CI (login, signup + email verification by code, session revocation).
- Interactive playground: auth UI with a two-pane API inspector, plus email-verification, 2FA and session panels.
- Coverage thresholds enforced in CI; Dependabot; contributing guide.

## [0.1.0] - 2026-06-15

### Added

- `AllauthProvider` — wires the headless client and shared session state to the tree, fetching the current session on mount and handling cookies + CSRF for the browser client.
- `useAuth` — session state (`status`, `user`, pending `flow`) plus `login`, `signup`, `logout` and `reauthenticate`.
- `usePassword` — password change and the reset-by-key flow.
- `useEmails` — list, add, remove, mark-primary, request-verification and verify email addresses.
- `useMFA` — authenticator list, TOTP setup/activation and recovery codes.
- `useWebAuthn` — passkey registration, login, authentication and re-authentication.
- `useSocialAuth` — provider redirect / token login, connected accounts and disconnect.
- `useSessions` — list and revoke active sessions.
- `useConfig` — fetch the allauth configuration.
- Structured error classes `AllauthRequestError` (well-formed API errors) and `AllauthTransportError` (network and non-JSON failures); data hooks expose `loading`/`error` and refetch automatically once authenticated.
- Complete TypeScript type contract for the django-allauth headless browser API.
- Dual ESM + CommonJS build with bundled type declarations; `react` and `react-dom` are peer dependencies (React 18 or 19).

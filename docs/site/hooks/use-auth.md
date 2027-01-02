# useAuth

Core authentication: session state plus `login`, `signup`, `logout` and
`reauthenticate`.

## Result

```ts
interface UseAuthResult {
  /** 'loading' | 'authenticated' | 'unauthenticated' | 'reauthentication_required' */
  status: AuthStatus
  /** The authenticated user, or null. */
  user: User | null
  /** The pending authentication flow (verify_email, mfa_authenticate...), or null. */
  flow: FlowState | null
  /** Error from the initial session check, or null. */
  error: Error | null
  login(credentials: LoginCredentials): Promise<AuthFlowResponse>
  signup(data: SignupData): Promise<AuthFlowResponse>
  logout(): Promise<AuthFlowResponse>
  reauthenticate(data: ReauthenticateData): Promise<AuthFlowResponse>
  /** Fetch the session again. Rejects on a network failure, keeping the known session. */
  refresh(): Promise<AuthFlowResponse>
  /** Send a one-time login code by email, or by SMS with { phone }; opens the login_by_code flow. */
  requestLoginCode(recipient: string | CodeRecipient): Promise<AuthFlowResponse>
  /** Complete the login_by_code flow with the emailed code. */
  confirmLoginCode(code: string): Promise<AuthFlowResponse>
  /** Resend the pending login code. Throws when none is pending or rate limited. */
  resendLoginCode(): Promise<void>
  /** Send a code to confirm the identity of the signed-in user. */
  requestReauthenticationCode(recipient: string | CodeRecipient): Promise<void>
  /** Re-authenticate with that code. */
  confirmReauthenticationCode(code: string): Promise<AuthFlowResponse>
  /** Resend that code. Throws when none is pending or rate limited. */
  resendReauthenticationCode(): Promise<void>
}
```

## Login by code

Passwordless login with a one-time emailed code (requires
`ACCOUNT_LOGIN_BY_CODE_ENABLED = True` on the backend):

```tsx
const { flow, requestLoginCode, confirmLoginCode } = useAuth()

await requestLoginCode('me@example.com')
// flow.current.id === 'login_by_code' — show the code form
const response = await confirmLoginCode(code)
if (response.errors?.length) {
  // wrong or expired code
}
```

## Confirm the identity by code

A sensitive action answers 401 until the user confirms their identity again. An
account created with Google or Keycloak has no password for that: send it a code.
The flow lists the verified addresses and number of the account.

```tsx
try {
  await activateTOTP(code)
} catch (error) {
  if (!(error instanceof AllauthRequestError) || !error.reauthenticationRequired) throw error
  const byCode = error.flows.find((flow) => flow.id === 'reauthenticate_by_code')
  if (byCode?.recipients) await requestReauthenticationCode(byCode.recipients[0])
  // ask for the code -> confirmReauthenticationCode(code), then retry the action
}
```

## Example

```tsx
import { useAuth } from 'react-allauth'

function Account() {
  const { status, user, flow, login, logout } = useAuth()

  if (status === 'loading') return <p>Loading…</p>
  if (status === 'authenticated') {
    return <button onClick={() => logout()}>Sign out {user?.display}</button>
  }
  if (flow?.current?.id === 'mfa_authenticate') {
    return <TwoFactorForm /> // -> useMFA().authenticate(code)
  }
  return <LoginForm onSubmit={login} />
}
```

## Notes

- `login`/`signup`/`logout`/`reauthenticate` are flow methods: they return the
  allauth envelope without throwing on API error statuses — read
  `response.errors` for form feedback (see [Error handling](../guide/errors)).
- `signup` sends extra keys as is, for a backend with a custom
  `ACCOUNT_SIGNUP_FORM_CLASS`.
- A successful call updates the shared session automatically; every other hook
  re-renders with the new state.
- `status === 'reauthentication_required'` means the session is authenticated
  but a sensitive action needs a fresh proof: call `reauthenticate` (password),
  `confirmReauthenticationCode` (emailed code), `useMFA().reauthenticate` (2FA
  code) or `useWebAuthn().reauthenticate` (passkey).
- Call `refresh` when something outside these hooks changed the session, e.g.
  your own API answered 401 or deleted the account.

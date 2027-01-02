# useWebAuthn

Passkey (WebAuthn) registration and authentication, including passkey login
and re-authentication. Browser ceremonies are handled through
`@simplewebauthn/browser`.

## Result

```ts
interface UseWebAuthnResult {
  /** Register a new passkey; `passwordless` asks for one that can log in on its own. */
  register(name?: string, options?: { passwordless?: boolean }): Promise<WebAuthnAuthenticator>
  /** Complete an MFA step using a passkey. */
  authenticate(): Promise<AuthFlowResponse>
  /** Log in using a passkey, or from the browser's suggestions with `autofill`. */
  login(options?: { autofill?: boolean }): Promise<AuthFlowResponse>
  /** Re-authenticate using a passkey. */
  reauthenticate(): Promise<AuthFlowResponse>
  /** Rename a registered passkey. */
  rename(id: number, name: string): Promise<WebAuthnAuthenticator>
  /** Remove registered passkeys. */
  remove(ids: number[]): Promise<void>
  /** Sign up passwordless: create the account, then register a passkey. */
  signup(data: PasskeySignupData, name?: string): Promise<AuthFlowResponse>
  /** Register the passkey of a pending `mfa_signup_webauthn` flow. */
  completeSignup(name?: string): Promise<AuthFlowResponse>
}
```

## Passwordless signup

`signup` runs the full ceremony — create the account, fetch creation options,
run the browser prompt, post the credential (requires
`MFA_PASSKEY_SIGNUP_ENABLED = True` on the backend):

```tsx
const { signup } = useWebAuthn()
const response = await signup({ email: 'new@example.com' }, 'My passkey')
```

When the email must be verified first, `signup` returns with a pending
`verify_email` flow. Verify it with `useEmails().verify`, then register the
passkey:

```tsx
if (flow?.current?.id === 'mfa_signup_webauthn') {
  await completeSignup('My passkey')
}
```

## Passkeys in the login field

With `autofill`, no prompt opens: the browser suggests the passkeys in a field
marked `autocomplete="username webauthn"`. Start it once, when the form appears:

```tsx
useEffect(() => {
  login({ autofill: true }).catch(() => {
    // no passkey picked, or not supported: the form still works
  })
}, [login])
```

## Example

```tsx
import { useWebAuthn } from 'react-allauth'

function PasskeyLogin() {
  const { login } = useWebAuthn()

  return (
    <button
      onClick={async () => {
        const response = await login() // triggers the browser passkey prompt
        if (response.errors?.length) {
          // ceremony rejected by the server
        }
      }}
    >
      Sign in with a passkey
    </button>
  )
}
```

## Notes

- Each method drives the full ceremony: fetch options from the backend, run
  the browser prompt, post the credential back.
- `register` requires an authenticated session and throws
  `AllauthRequestError` when the backend refuses to hand out creation options
  (typically `reauthentication_required`).
- The browser prompt itself can reject (user cancel, no authenticator): that
  surfaces as the DOM exception from `@simplewebauthn/browser` — handle it in
  your UI.
- The ceremony-completing calls are flow methods returning the envelope.
- `rename` and `remove` are mutations (they throw `AllauthRequestError`);
  refresh the authenticator list afterwards with `useMFA().reload()`.

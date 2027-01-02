# usePassword

Password change for signed-in users and the reset-by-key flow for everyone
else.

## Result

```ts
interface UsePasswordResult {
  change(input: ChangePasswordInput): Promise<void>
  requestReset(email: string): Promise<void>
  /** Check a reset key or code and return its user. Throws when wrong or expired. */
  checkResetKey(key: string): Promise<User>
  confirmReset(input: ConfirmPasswordResetInput): Promise<AuthFlowResponse>
}
```

## Example

```tsx
import { usePassword } from 'react-allauth'

function ResetPassword({ resetKey }: { resetKey: string }) {
  const { confirmReset } = usePassword()

  async function submit(password: string) {
    const response = await confirmReset({ key: resetKey, password })
    if (response.errors?.length) {
      // show field errors
    }
  }
  // ...
}
```

## First password of a provider account

An account created with Google, Apple or Keycloak has no password
(`user.has_usable_password` is `false`). Leave `current_password` out to set one:

```tsx
await change({ new_password: password })
```

## Reset by code

With `ACCOUNT_PASSWORD_RESET_BY_CODE_ENABLED = True`, `requestReset` opens the
`password_reset_by_code` flow. The code is then the key:

```tsx
await requestReset(email)
// flow.current.id === 'password_reset_by_code': show the code form
await checkResetKey(code) // optional, before asking for the new password
await confirmReset({ key: code, password })
```

## Notes

- `change` and `requestReset` are mutations: they throw `AllauthRequestError`
  on failure. `requestReset` intentionally does not reveal whether the email
  exists.
- `change` throws a 401 with `reauthenticationRequired: false` when the session
  is over, and `useAuth` then reports it. Either it had expired, or the backend
  logs users out after a successful change
  (`ACCOUNT_LOGOUT_ON_PASSWORD_CHANGE = True`): allauth answers the same in both
  cases.
- `confirmReset` is a flow method: it returns the envelope (the user may be
  signed in directly depending on backend settings) — read `response.errors`.
- The reset key arrives by email at the URL configured in
  `HEADLESS_FRONTEND_URLS["account_reset_password_from_key"]`; route it to
  your form.

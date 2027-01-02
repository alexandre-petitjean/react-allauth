# usePhone

Manage the phone number of the account and its verification, which also
completes a pending signup.

## Result

```ts
interface UsePhoneResult {
  /** The phone number of the account, or null when it has none. */
  phone: PhoneNumber | null
  loading: boolean
  error: Error | null
  /** Refetch the phone number. */
  reload(): Promise<void>
  /** Send a code to a new number, which replaces the current one once verified. */
  change(phone: string): Promise<void>
  /** Verify the number with the code received by SMS. */
  verify(code: string): Promise<AuthFlowResponse>
  /** Resend the code of the pending signup or login. */
  resendCode(): Promise<void>
}
```

## Backend

allauth stores no number and sends no SMS itself: your account adapter must
implement `get_phone`, `set_phone`, `set_phone_verified`, `get_user_by_phone` and
`send_verification_code_sms`. Add `"phone*"` to `ACCOUNT_SIGNUP_FIELDS` and, to log
in with it, `"phone"` to `ACCOUNT_LOGIN_METHODS`.

## Example

```tsx
import { useAuth, usePhone } from 'react-allauth'

function VerifyPhone() {
  const { flow } = useAuth()
  const { verify } = usePhone()

  if (flow?.current?.id !== 'verify_phone') return null

  async function submit(code: string) {
    const response = await verify(code)
    if (response.errors?.length) {
      // wrong or expired code
    }
  }
  // ...
}
```

## Notes

- Numbers use the E.164 format, e.g. `+33612345678`.
- `phone` keeps the current number until `verify` succeeds on the new one.
- `change` and `resendCode` are mutations: they throw `AllauthRequestError`.
  `verify` is a flow method: it returns the envelope.
- `resendCode` needs `ACCOUNT_PHONE_VERIFICATION_SUPPORTS_RESEND = True` and serves
  a pending signup or login. For a signed-in user, call `change` again.
- During a pending `verify_phone` flow, `change` replaces the number to verify
  (`ACCOUNT_PHONE_VERIFICATION_SUPPORTS_CHANGE = True`).

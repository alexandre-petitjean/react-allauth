import { useState, type FormEvent } from 'react'
import { AllauthRequestError, useAuth, useMFA } from 'react-allauth'
import type { AllauthError, TOTPSetup } from 'react-allauth'
import { errorsFrom } from '../lib/formErrors'
import { FormErrors } from './FormErrors'

/** Turn on TOTP two-factor authentication and read the recovery codes. */
export function MfaPanel() {
  const { reauthenticate } = useAuth()
  const { authenticators, loading, getTOTPSetup, activateTOTP, viewRecoveryCodes } =
    useMFA()
  const [setup, setSetup] = useState<TOTPSetup | null>(null)
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [needsPassword, setNeedsPassword] = useState(false)
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([])
  const [errors, setErrors] = useState<AllauthError[]>([])

  const hasTOTP = authenticators.some(({ type }) => type === 'totp')

  /** Sensitive actions answer 401 until the password is confirmed again. */
  async function run(action: () => Promise<void>) {
    setErrors([])
    try {
      await action()
    } catch (caught) {
      if (caught instanceof AllauthRequestError && caught.reauthenticationRequired) {
        setNeedsPassword(true)
      } else {
        setErrors(errorsFrom(caught))
      }
    }
  }

  async function handleActivate(event: FormEvent) {
    event.preventDefault()
    await run(async () => {
      await activateTOTP(code)
      setSetup(null)
      setCode('')
    })
  }

  async function handlePassword(event: FormEvent) {
    event.preventDefault()
    await run(async () => {
      const response = await reauthenticate({ password })
      if (response.errors?.length) {
        setErrors(response.errors)
        return
      }
      setNeedsPassword(false)
      setPassword('')
    })
  }

  if (loading) return <p className="muted">Loading authenticators…</p>

  return (
    <section>
      <h2>Two-factor authentication</h2>
      <p role="status">{hasTOTP ? 'Enabled' : 'Disabled'}</p>

      {!hasTOTP && !setup && (
        <button
          className="button"
          type="button"
          onClick={() => void run(async () => setSetup(await getTOTPSetup()))}
        >
          Set up
        </button>
      )}

      {needsPassword && (
        <form className="form" onSubmit={(event) => void handlePassword(event)}>
          <h3>Confirm your password</h3>
          <label className="field">
            Password
            <input
              type="password"
              value={password}
              required
              autoComplete="current-password"
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          <button className="button" type="submit">
            Confirm
          </button>
        </form>
      )}

      {setup && !needsPassword && (
        <form className="form" onSubmit={(event) => void handleActivate(event)}>
          <p>
            Secret: <code data-testid="totp-secret">{setup.secret}</code>
          </p>
          <label className="field">
            Code
            <input
              type="text"
              value={code}
              required
              autoComplete="one-time-code"
              onChange={(event) => setCode(event.target.value)}
            />
          </label>
          <button className="button" type="submit">
            Activate
          </button>
        </form>
      )}

      {hasTOTP && !needsPassword && (
        <button
          className="button"
          type="button"
          onClick={() =>
            void run(async () => setRecoveryCodes(await viewRecoveryCodes()))
          }
        >
          Show recovery codes
        </button>
      )}
      {recoveryCodes.length > 0 && (
        <ul className="recovery-codes">
          {recoveryCodes.map((recoveryCode) => (
            <li key={recoveryCode}>{recoveryCode}</li>
          ))}
        </ul>
      )}
      <FormErrors errors={errors} />
    </section>
  )
}

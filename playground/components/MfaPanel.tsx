import { useState, type FormEvent } from 'react'
import { AllauthRequestError, useAuth, useMFA } from 'react-allauth'
import type { AllauthError, AuthFlowResponse, Flow, TOTPSetup } from 'react-allauth'
import { errorsFrom } from '../lib/formErrors'
import { FormErrors } from './FormErrors'

/** Turn on TOTP two-factor authentication and read the recovery codes. */
export function MfaPanel() {
  const {
    reauthenticate,
    requestReauthenticationCode,
    confirmReauthenticationCode,
  } = useAuth()
  const { authenticators, loading, getTOTPSetup, activateTOTP, viewRecoveryCodes } =
    useMFA()
  const [setup, setSetup] = useState<TOTPSetup | null>(null)
  const [code, setCode] = useState('')
  const [proof, setProof] = useState('')
  // Flows accepted to confirm the identity, when a sensitive action asks for it.
  const [flows, setFlows] = useState<Flow[] | null>(null)
  const [codeSent, setCodeSent] = useState(false)
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([])
  const [errors, setErrors] = useState<AllauthError[]>([])

  const byPassword = flows?.some(({ id }) => id === 'reauthenticate') ?? false
  const recipient = flows?.find(({ id }) => id === 'reauthenticate_by_code')
    ?.recipients?.[0]
  const hasTOTP = authenticators.some(({ type }) => type === 'totp')

  /** Sensitive actions answer 401 until the user confirms their identity again. */
  async function run(action: () => Promise<void>) {
    setErrors([])
    try {
      await action()
    } catch (caught) {
      if (caught instanceof AllauthRequestError && caught.reauthenticationRequired) {
        setFlows(caught.flows)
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

  async function handleProof(event: FormEvent) {
    event.preventDefault()
    await run(async () => {
      const response: AuthFlowResponse = codeSent
        ? await confirmReauthenticationCode(proof)
        : await reauthenticate({ password: proof })
      if (response.errors?.length) {
        setErrors(response.errors)
        return
      }
      setFlows(null)
      setCodeSent(false)
      setProof('')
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

      {flows && (
        <form className="form" onSubmit={(event) => void handleProof(event)}>
          <h3>Confirm your identity</h3>
          {(byPassword || codeSent) && (
            <>
              <label className="field">
                {codeSent ? 'Emailed code' : 'Password'}
                <input
                  type={codeSent ? 'text' : 'password'}
                  value={proof}
                  required
                  autoComplete={codeSent ? 'one-time-code' : 'current-password'}
                  onChange={(event) => setProof(event.target.value)}
                />
              </label>
              <button className="button" type="submit">
                Confirm
              </button>
            </>
          )}
          {recipient && !codeSent && (
            <button
              className="button"
              type="button"
              onClick={() =>
                void run(async () => {
                  await requestReauthenticationCode(recipient)
                  setCodeSent(true)
                })
              }
            >
              Email me a code
            </button>
          )}
        </form>
      )}

      {setup && !flows && (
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

      {hasTOTP && !flows && (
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

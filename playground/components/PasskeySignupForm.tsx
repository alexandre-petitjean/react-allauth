import { useState, type FormEvent } from 'react'
import { useAuth, useWebAuthn } from 'react-allauth'
import type { AllauthError } from 'react-allauth'
import { errorsFrom } from '../lib/formErrors'
import { FormErrors } from './FormErrors'

/** Create an account without a password; the email is verified in between. */
export function PasskeySignupForm() {
  const { flow } = useAuth()
  const { signup, completeSignup } = useWebAuthn()
  const [email, setEmail] = useState('')
  const [errors, setErrors] = useState<AllauthError[]>([])
  const [submitting, setSubmitting] = useState(false)

  const pending = flow?.current?.id === 'mfa_signup_webauthn'

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setSubmitting(true)
    setErrors([])
    try {
      const response = pending
        ? await completeSignup('Playground passkey')
        : await signup({ email }, 'Playground passkey')
      setErrors(response.errors ?? [])
    } catch (caught) {
      setErrors(errorsFrom(caught))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form className="form" onSubmit={(event) => void handleSubmit(event)}>
      <h2>Passkey account</h2>
      {!pending && (
        <label className="field">
          Email
          <input
            type="email"
            value={email}
            required
            autoComplete="email"
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
      )}
      <button className="button" type="submit" disabled={submitting}>
        {submitting ? '…' : pending ? 'Create passkey' : 'Create account'}
      </button>
      <FormErrors errors={errors} />
    </form>
  )
}

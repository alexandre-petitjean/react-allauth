import { useState, type FormEvent } from 'react'
import { usePassword } from 'react-allauth'
import type { AllauthError } from 'react-allauth'
import { errorsFrom } from '../lib/formErrors'
import { FormErrors } from './FormErrors'

/** Ask for a password reset link by email. */
export function ForgotPasswordForm() {
  const { requestReset } = usePassword()
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [errors, setErrors] = useState<AllauthError[]>([])
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setSubmitting(true)
    setErrors([])
    setSent(false)
    try {
      await requestReset(email)
      setSent(true)
    } catch (caught) {
      setErrors(errorsFrom(caught))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form className="form" onSubmit={(event) => void handleSubmit(event)}>
      <h2>Forgot password</h2>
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
      <button className="button" type="submit" disabled={submitting}>
        {submitting ? '…' : 'Send reset link'}
      </button>
      {sent && (
        <p className="muted" role="status">
          Reset link sent, check your inbox.
        </p>
      )}
      <FormErrors errors={errors} />
    </form>
  )
}

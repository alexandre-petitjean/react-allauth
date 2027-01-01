import { useState, type FormEvent } from 'react'
import { usePassword } from 'react-allauth'
import type { AllauthError } from 'react-allauth'
import { errorsFrom } from '../lib/formErrors'
import { FormErrors } from './FormErrors'

/** Choose a new password from the emailed link, which carries `resetKey`. */
export function ResetPasswordForm({ resetKey }: { resetKey: string }) {
  const { confirmReset } = usePassword()
  const [password, setPassword] = useState('')
  const [done, setDone] = useState(false)
  const [errors, setErrors] = useState<AllauthError[]>([])
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setSubmitting(true)
    setErrors([])
    try {
      // A successful reset answers 401: the password changed, but the user
      // still has to log in. Only the presence of errors means a failure.
      const response = await confirmReset({ key: resetKey, password })
      if (response.errors?.length) setErrors(response.errors)
      else setDone(true)
    } catch (caught) {
      setErrors(errorsFrom(caught))
    } finally {
      setSubmitting(false)
    }
  }

  if (done) {
    return (
      <p role="status">
        Password changed. <a href="/">Back to log in</a>
      </p>
    )
  }

  return (
    <form className="form" onSubmit={(event) => void handleSubmit(event)}>
      <h2>Choose a new password</h2>
      <label className="field">
        New password
        <input
          type="password"
          value={password}
          required
          autoComplete="new-password"
          onChange={(event) => setPassword(event.target.value)}
        />
      </label>
      <button className="button" type="submit" disabled={submitting}>
        {submitting ? '…' : 'Change password'}
      </button>
      <FormErrors errors={errors} />
    </form>
  )
}

import { useState, type FormEvent } from 'react'
import { useAuth, usePassword } from 'react-allauth'
import type { AllauthError } from 'react-allauth'
import { errorsFrom } from '../lib/formErrors'
import { FormErrors } from './FormErrors'

/** Change the password, or set the first one of a provider account. */
export function PasswordPanel() {
  const { user } = useAuth()
  const { change } = usePassword()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [done, setDone] = useState(false)
  const [errors, setErrors] = useState<AllauthError[]>([])
  const hasPassword = user?.has_usable_password ?? false

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setErrors([])
    setDone(false)
    try {
      await change({
        ...(hasPassword && { current_password: current }),
        new_password: next,
      })
      setDone(true)
      setCurrent('')
      setNext('')
    } catch (caught) {
      setErrors(errorsFrom(caught))
    }
  }

  return (
    <form className="form" onSubmit={(event) => void handleSubmit(event)}>
      <h2>{hasPassword ? 'Change your password' : 'Set a password'}</h2>
      {hasPassword && (
        <label className="field">
          Current password
          <input
            type="password"
            value={current}
            required
            autoComplete="current-password"
            onChange={(event) => setCurrent(event.target.value)}
          />
        </label>
      )}
      <label className="field">
        New password
        <input
          type="password"
          value={next}
          required
          autoComplete="new-password"
          onChange={(event) => setNext(event.target.value)}
        />
      </label>
      <button className="button" type="submit">
        Save password
      </button>
      {done && <p role="status">Password saved.</p>}
      <FormErrors errors={errors} />
    </form>
  )
}

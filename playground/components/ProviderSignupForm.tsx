import { useEffect, useState, type FormEvent } from 'react'
import { useSocialAuth } from 'react-allauth'
import type { AllauthError } from 'react-allauth'
import { errorsFrom } from '../lib/formErrors'
import { FormErrors } from './FormErrors'

/** Create the account of a provider login that lacks some information. */
export function ProviderSignupForm() {
  const { getPendingSignup, providerSignup } = useSocialAuth()
  const [email, setEmail] = useState('')
  const [provider, setProvider] = useState('')
  const [errors, setErrors] = useState<AllauthError[]>([])

  useEffect(() => {
    getPendingSignup().then(
      (signup) => {
        setProvider(signup.account.provider.name)
        setEmail(signup.email[0]?.email ?? '')
      },
      (caught: unknown) => setErrors(errorsFrom(caught)),
    )
  }, [getPendingSignup])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    try {
      setErrors((await providerSignup({ email })).errors ?? [])
    } catch (caught) {
      setErrors(errorsFrom(caught))
    }
  }

  return (
    <form className="form" onSubmit={(event) => void handleSubmit(event)}>
      <h2>Finish signing up with {provider}</h2>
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
      <button className="button" type="submit">
        Create account
      </button>
      <FormErrors errors={errors} />
    </form>
  )
}

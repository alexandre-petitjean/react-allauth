import { useAuth } from 'react-allauth'
import { CredentialsForm } from './CredentialsForm'
import { ForgotPasswordForm } from './ForgotPasswordForm'
import { LoginByCodeForm } from './LoginByCodeForm'
import { MfaAuthenticateForm } from './MfaAuthenticateForm'
import { PasskeySignupForm } from './PasskeySignupForm'
import { PasswordPanel } from './PasswordPanel'
import { ProviderButtons } from './ProviderButtons'
import { ProviderSignupForm } from './ProviderSignupForm'
import { MfaPanel } from './MfaPanel'
import { ResetPasswordForm } from './ResetPasswordForm'
import { SessionsPanel } from './SessionsPanel'
import { VerifyEmailForm } from './VerifyEmailForm'

// Path of the emailed link, see HEADLESS_FRONTEND_URLS in the backend settings.
const RESET_PATH = '/account/password/reset/key/'

/** Interactive auth demo: login, signup, logout and current state. */
export function AuthDemo() {
  const { status, user, flow, login, signup, logout } = useAuth()

  if (status === 'loading') {
    return <p className="muted">Loading…</p>
  }

  if (window.location.pathname.startsWith(RESET_PATH)) {
    const resetKey = window.location.pathname.slice(RESET_PATH.length)
    return <ResetPasswordForm resetKey={resetKey} />
  }

  if (status === 'authenticated') {
    return (
      <section className="signed-in">
        <p>
          Signed in as{' '}
          <strong>{user?.display ?? user?.email ?? 'unknown user'}</strong>
        </p>
        <button className="button" type="button" onClick={() => void logout()}>
          Log out
        </button>
        <PasswordPanel />
        <MfaPanel />
        <SessionsPanel />
      </section>
    )
  }

  const pendingMfa =
    flow?.current?.id === 'mfa_authenticate' ? flow.current : null
  const pendingVerification = flow?.current?.id === 'verify_email'

  return (
    <div>
      {flow?.current?.id === 'provider_signup' && <ProviderSignupForm />}
      {pendingVerification && <VerifyEmailForm />}
      {pendingMfa && (
        <>
          <p className="muted" role="status">
            MFA required ({pendingMfa.types?.join(', ') ?? 'authenticator'}).
          </p>
          <MfaAuthenticateForm />
        </>
      )}
      <CredentialsForm title="Log in" submitLabel="Log in" onSubmit={login} />
      <ProviderButtons />
      <LoginByCodeForm />
      <ForgotPasswordForm />
      <CredentialsForm title="Sign up" submitLabel="Sign up" onSubmit={signup} />
      <PasskeySignupForm />
    </div>
  )
}

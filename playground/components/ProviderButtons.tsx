import { useConfig, useSocialAuth } from 'react-allauth'

/** One login button per provider enabled on the backend. */
export function ProviderButtons() {
  const { config } = useConfig()
  const { redirectToProvider } = useSocialAuth()

  return (
    <section>
      <h2>Log in with a provider</h2>
      {config?.socialaccount?.providers.map(({ id, name }) => (
        <button
          key={id}
          className="button"
          type="button"
          onClick={() => redirectToProvider(id, `${window.location.origin}/`)}
        >
          Continue with {name}
        </button>
      ))}
    </section>
  )
}

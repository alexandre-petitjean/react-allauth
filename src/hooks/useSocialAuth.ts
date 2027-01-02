import { useCallback } from 'react'
import { useAllauthContext } from './useAllauthContext'
import { useResource } from './useResource'
import { ensureData, ensureOk } from '../errors'
import type {
  AuthFlowResponse,
  AuthProcess,
  PendingProviderSignup,
  ProviderAccount,
  ProviderSignupData,
  ProviderToken,
} from '../types'

export interface UseSocialAuthResult {
  /** Third-party accounts connected to the user. */
  connections: ProviderAccount[]
  loading: boolean
  error: Error | null
  /** Refetch the connected accounts. */
  reload(): Promise<void>
  /** Navigate to the provider's redirect (OAuth) flow. */
  redirectToProvider(
    providerId: string,
    callbackUrl: string,
    process?: AuthProcess,
  ): void
  /** Authenticate by handing over a token retrieved elsewhere. */
  authenticateByToken(
    providerId: string,
    token: ProviderToken,
    process?: AuthProcess,
  ): Promise<AuthFlowResponse>
  /**
   * Read the identity of a pending `provider_signup` flow, to prefill the form.
   * Throws a 409 when none is pending.
   */
  getPendingSignup(): Promise<PendingProviderSignup>
  /** Complete a pending provider signup. Extra keys of `data` are sent as is. */
  providerSignup<T extends ProviderSignupData>(data: T): Promise<AuthFlowResponse>
  /** Disconnect a connected provider account. */
  disconnect(account: ProviderAccount): Promise<void>
}

/** Third-party (social) authentication and connected accounts. */
export function useSocialAuth(): UseSocialAuthResult {
  const { client, session, applyResponse } = useAllauthContext()
  const isAuthenticated = session?.meta?.is_authenticated ?? false
  const fetcher = useCallback(
    () =>
      isAuthenticated
        ? client.getProviders().then((response) => ensureOk(response).data ?? [])
        : Promise.resolve<ProviderAccount[]>([]),
    [client, isAuthenticated],
  )
  const { data, loading, error, reload, setData } = useResource(fetcher)

  const redirectToProvider = useCallback(
    (providerId: string, callbackUrl: string, process: AuthProcess = 'login') => {
      client.redirectToProvider(providerId, callbackUrl, process)
    },
    [client],
  )

  const authenticateByToken = useCallback(
    async (
      providerId: string,
      token: ProviderToken,
      process: AuthProcess = 'login',
    ) => {
      const response = applyResponse(
        await client.providerToken(providerId, token, process),
      )
      if (isAuthenticated && response.status === 200) await reload()
      return response
    },
    [client, applyResponse, isAuthenticated, reload],
  )

  const getPendingSignup = useCallback(
    async () => ensureData(await client.getPendingProviderSignup()),
    [client],
  )

  const providerSignup = useCallback(
    async (data: ProviderSignupData) =>
      applyResponse(await client.providerSignup(data)),
    [client, applyResponse],
  )

  const disconnect = useCallback(
    async (account: ProviderAccount) => {
      setData(
        ensureOk(
          await client.disconnectProvider(account.provider.id, account.uid),
        ).data ?? [],
      )
    },
    [client, setData],
  )

  return {
    connections: data ?? [],
    loading,
    error,
    reload,
    redirectToProvider,
    authenticateByToken,
    getPendingSignup,
    providerSignup,
    disconnect,
  }
}

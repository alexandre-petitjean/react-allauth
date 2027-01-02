import { useCallback } from 'react'
import { startAuthentication, startRegistration } from '@simplewebauthn/browser'
import { useAllauthContext } from './useAllauthContext'
import { AllauthRequestError, ensureData, ensureOk } from '../errors'
import type {
  AuthFlowResponse,
  PasskeySignupData,
  WebAuthnAuthenticator,
  WebAuthnFlow,
} from '../types'

export interface UseWebAuthnResult {
  /**
   * Register a new passkey on the authenticated account. `passwordless` asks for
   * one that can log in on its own; without it, it may only serve as a second
   * factor.
   */
  register(
    name?: string,
    options?: { passwordless?: boolean },
  ): Promise<WebAuthnAuthenticator>
  /** Complete an MFA step using a passkey. */
  authenticate(): Promise<AuthFlowResponse>
  /**
   * Log in using a passkey. With `autofill`, no prompt opens: the browser
   * suggests passkeys in the field marked `autocomplete="username webauthn"`,
   * and the promise settles once one is picked.
   */
  login(options?: { autofill?: boolean }): Promise<AuthFlowResponse>
  /** Re-authenticate using a passkey. */
  reauthenticate(): Promise<AuthFlowResponse>
  /** Rename a registered passkey. */
  rename(id: number, name: string): Promise<WebAuthnAuthenticator>
  /** Remove registered passkeys. Refresh lists via `useMFA().reload()`. */
  remove(ids: number[]): Promise<void>
  /**
   * Sign up passwordless: create the account, then register a passkey. Returns
   * before the passkey step when the data is refused or when the email must be
   * verified first; finish with `completeSignup` once `mfa_signup_webauthn` is
   * the pending flow. Extra keys of `data` are sent as is.
   */
  signup<T extends PasskeySignupData>(
    data: T,
    name?: string,
  ): Promise<AuthFlowResponse>
  /** Register the passkey of a pending `mfa_signup_webauthn` flow. */
  completeSignup(name?: string): Promise<AuthFlowResponse>
}

/** WebAuthn / passkey registration and authentication. */
export function useWebAuthn(): UseWebAuthnResult {
  const { client, applyResponse } = useAllauthContext()

  const register = useCallback(
    async (name?: string, options?: { passwordless?: boolean }) => {
      const optionsResponse = await client.getWebAuthnCreationOptions(
        options?.passwordless,
      )
      const publicKey = optionsResponse.data?.creation_options?.publicKey
      if (!publicKey) throw new AllauthRequestError(optionsResponse)

      const credential = await startRegistration({ optionsJSON: publicKey })
      return ensureData(await client.registerWebAuthn(name, credential))
    },
    [client],
  )

  const runCeremony = useCallback(
    async (flow: WebAuthnFlow, autofill = false) => {
      const optionsResponse = await client.getWebAuthnRequestOptions(flow)
      const publicKey = optionsResponse.data?.request_options?.publicKey
      if (!publicKey) throw new AllauthRequestError(optionsResponse)

      const credential = await startAuthentication({
        optionsJSON: publicKey,
        useBrowserAutofill: autofill,
      })
      return applyResponse(await client.postWebAuthnCredential(flow, credential))
    },
    [client, applyResponse],
  )

  const authenticate = useCallback(
    () => runCeremony('authenticate'),
    [runCeremony],
  )
  const login = useCallback(
    (options?: { autofill?: boolean }) => runCeremony('login', options?.autofill),
    [runCeremony],
  )
  const reauthenticate = useCallback(
    () => runCeremony('reauthenticate'),
    [runCeremony],
  )

  const rename = useCallback(
    async (id: number, name: string) =>
      ensureData(await client.renameWebAuthn(id, name)),
    [client],
  )

  const remove = useCallback(
    async (ids: number[]) => {
      ensureOk(await client.removeWebAuthn(ids))
    },
    [client],
  )

  const completeSignup = useCallback(
    async (name?: string) => {
      const optionsResponse = await client.getWebAuthnSignupOptions()
      const publicKey = optionsResponse.data?.creation_options?.publicKey
      if (!publicKey) throw new AllauthRequestError(optionsResponse)

      const credential = await startRegistration({ optionsJSON: publicKey })
      return applyResponse(await client.completeWebAuthnSignup(name, credential))
    },
    [client, applyResponse],
  )

  const signup = useCallback(
    async (data: PasskeySignupData, name?: string) => {
      const response = applyResponse(await client.signupWebAuthn(data))
      const canRegister = response.data?.flows?.some(
        (flow) => flow.id === 'mfa_signup_webauthn' && flow.is_pending,
      )
      return canRegister ? completeSignup(name) : response
    },
    [client, applyResponse, completeSignup],
  )

  return {
    register,
    authenticate,
    login,
    reauthenticate,
    rename,
    remove,
    signup,
    completeSignup,
  }
}

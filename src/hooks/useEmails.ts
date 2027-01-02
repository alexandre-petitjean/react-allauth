import { useCallback } from 'react'
import { useAllauthContext } from './useAllauthContext'
import { useResource } from './useResource'
import { ensureData, ensureOk } from '../errors'
import type {
  AuthFlowResponse,
  EmailAddress,
  EmailVerificationInfo,
} from '../types'

export interface UseEmailsResult {
  /** Email addresses on the account. */
  emails: EmailAddress[]
  loading: boolean
  error: Error | null
  /** Refetch the email list. */
  reload(): Promise<void>
  /**
   * Add an address. During a pending `verify_email` flow, it replaces the
   * address to verify (`ACCOUNT_EMAIL_VERIFICATION_SUPPORTS_CHANGE`).
   */
  add(email: string): Promise<void>
  remove(email: string): Promise<void>
  markPrimary(email: string): Promise<void>
  requestVerification(email: string): Promise<void>
  /**
   * Read which address a key verifies, without using it: ask for a click before
   * `verify`, as mail scanners open links. Throws when it is wrong or expired.
   */
  checkKey(key: string): Promise<EmailVerificationInfo>
  verify(key: string): Promise<AuthFlowResponse>
  /**
   * Resend the verification email of the pending signup flow. Unlike
   * `requestVerification`, this needs no authenticated session. Throws when
   * nothing is pending or the resend is rate limited.
   */
  resendVerification(): Promise<void>
}

/** Manage the account's email addresses and verification. */
export function useEmails(): UseEmailsResult {
  const { client, session, applyResponse } = useAllauthContext()
  const isAuthenticated = session?.meta?.is_authenticated ?? false
  const fetcher = useCallback(
    () =>
      isAuthenticated
        ? client.getEmails().then((response) => ensureOk(response).data ?? [])
        : Promise.resolve<EmailAddress[]>([]),
    [client, isAuthenticated],
  )
  const { data, loading, error, reload, setData } = useResource(fetcher)

  const add = useCallback(
    async (email: string) => {
      setData(ensureOk(await client.addEmail(email)).data ?? [])
    },
    [client, setData],
  )

  const remove = useCallback(
    async (email: string) => {
      setData(ensureOk(await client.removeEmail(email)).data ?? [])
    },
    [client, setData],
  )

  const markPrimary = useCallback(
    async (email: string) => {
      setData(ensureOk(await client.markEmailPrimary(email)).data ?? [])
    },
    [client, setData],
  )

  const requestVerification = useCallback(
    async (email: string) => {
      ensureOk(await client.requestEmailVerification(email))
    },
    [client],
  )

  const verify = useCallback(
    async (key: string) => {
      const response = applyResponse(await client.verifyEmail(key))
      // A new session loads the list by itself; an existing one would keep
      // showing the address as unverified.
      if (isAuthenticated && response.status === 200) await reload()
      return response
    },
    [client, applyResponse, isAuthenticated, reload],
  )

  const checkKey = useCallback(
    async (key: string) => {
      const response = await client.getEmailVerificationInfo(key)
      return {
        ...ensureData(response),
        is_authenticating: response.meta?.is_authenticating ?? false,
      }
    },
    [client],
  )

  // The resend reply is a bare 200 without session payload: applying it would
  // clobber the pending-flow state, so this is a mutation, not a flow method.
  const resendVerification = useCallback(async () => {
    ensureOk(await client.resendVerificationEmail())
  }, [client])

  return {
    emails: data ?? [],
    loading,
    error,
    reload,
    add,
    remove,
    markPrimary,
    requestVerification,
    checkKey,
    verify,
    resendVerification,
  }
}

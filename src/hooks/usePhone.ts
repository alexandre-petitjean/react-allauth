import { useCallback } from 'react'
import { useAllauthContext } from './useAllauthContext'
import { useResource } from './useResource'
import { ensureOk } from '../errors'
import type { AuthFlowResponse, PhoneNumber } from '../types'

export interface UsePhoneResult {
  /** The phone number of the account, or `null` when it has none. */
  phone: PhoneNumber | null
  loading: boolean
  error: Error | null
  /** Refetch the phone number. */
  reload(): Promise<void>
  /**
   * Send a code to a new number, in E.164 format. The number replaces the
   * current one once `verify` succeeds. During a pending `verify_phone` flow, it
   * replaces the number to verify (`ACCOUNT_PHONE_VERIFICATION_SUPPORTS_CHANGE`).
   */
  change(phone: string): Promise<void>
  /** Verify the number with the code received by SMS. */
  verify(code: string): Promise<AuthFlowResponse>
  /**
   * Resend the code of the pending signup or login. Throws when none is pending
   * or rate limited. For a signed-in user, call `change` again instead.
   */
  resendCode(): Promise<void>
}

/** Manage the phone number of the account and its verification. */
export function usePhone(): UsePhoneResult {
  const { client, session, applyResponse } = useAllauthContext()
  const isAuthenticated = session?.meta?.is_authenticated ?? false
  const fetcher = useCallback(
    () =>
      isAuthenticated
        ? client.getPhones().then((response) => ensureOk(response).data ?? [])
        : Promise.resolve<PhoneNumber[]>([]),
    [client, isAuthenticated],
  )
  const { data, loading, error, reload } = useResource(fetcher)

  // The reply echoes the unverified number, which the account does not have
  // yet: showing it would hide the number still in use.
  const change = useCallback(
    async (phone: string) => {
      ensureOk(await client.changePhone(phone))
    },
    [client],
  )

  const verify = useCallback(
    async (code: string) => {
      const response = applyResponse(await client.verifyPhone(code))
      if (isAuthenticated && response.status === 200) await reload()
      return response
    },
    [client, applyResponse, isAuthenticated, reload],
  )

  const resendCode = useCallback(async () => {
    ensureOk(await client.resendPhoneCode())
  }, [client])

  return {
    phone: data?.[0] ?? null,
    loading,
    error,
    reload,
    change,
    verify,
    resendCode,
  }
}

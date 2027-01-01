import { useCallback } from 'react'
import { useAllauthContext } from './useAllauthContext'
import { ensureOk, isReauthenticationRequired } from '../errors'
import type {
  AuthFlowResponse,
  ChangePasswordInput,
  ConfirmPasswordResetInput,
} from '../types'

export interface UsePasswordResult {
  /**
   * Change the password. Also throws a 401 when the session is over: either it
   * had expired, or the backend logs users out after a successful change
   * (`ACCOUNT_LOGOUT_ON_PASSWORD_CHANGE`). Both answers are identical.
   */
  change(input: ChangePasswordInput): Promise<void>
  requestReset(email: string): Promise<void>
  confirmReset(input: ConfirmPasswordResetInput): Promise<AuthFlowResponse>
}

/** Password change and the reset-by-key flow. */
export function usePassword(): UsePasswordResult {
  const { client, applyResponse } = useAllauthContext()

  const change = useCallback(
    async (input: ChangePasswordInput) => {
      const response = await client.changePassword(input)
      // The reply carries the session, which the change may have ended. A
      // re-authentication request leaves it as is, like in other mutations.
      if (response.meta && !isReauthenticationRequired(response)) {
        applyResponse(response)
      }
      ensureOk(response)
    },
    [client, applyResponse],
  )

  const requestReset = useCallback(
    async (email: string) => {
      ensureOk(await client.requestPasswordReset(email))
    },
    [client],
  )

  const confirmReset = useCallback(
    async (input: ConfirmPasswordResetInput) =>
      applyResponse(await client.resetPassword(input)),
    [client, applyResponse],
  )

  return { change, requestReset, confirmReset }
}

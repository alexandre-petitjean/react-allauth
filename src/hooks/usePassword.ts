import { useCallback } from 'react'
import { useAllauthContext } from './useAllauthContext'
import { ensureData, ensureOk, isReauthenticationRequired } from '../errors'
import type {
  AuthFlowResponse,
  ChangePasswordInput,
  ConfirmPasswordResetInput,
  User,
} from '../types'

export interface UsePasswordResult {
  /**
   * Change the password, or set a first one when `current_password` is left out
   * and the account has none (`user.has_usable_password`). Also throws a 401 when the session is over: either it
   * had expired, or the backend logs users out after a successful change
   * (`ACCOUNT_LOGOUT_ON_PASSWORD_CHANGE`). Both answers are identical.
   */
  change(input: ChangePasswordInput): Promise<void>
  /**
   * Email a reset link, or a code when `ACCOUNT_PASSWORD_RESET_BY_CODE_ENABLED`
   * is set; the code opens the `password_reset_by_code` flow.
   */
  requestReset(email: string): Promise<void>
  /**
   * Check a reset key or code before asking for the new password, and return
   * the user it belongs to. Throws when it is wrong or expired.
   */
  checkResetKey(key: string): Promise<User>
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
      const response = await client.requestPasswordReset(email)
      // By code, the reply is the session with the pending flow: a 401 then
      // means "code sent", not a failure.
      if (response.status === 401 && response.data?.flows) {
        applyResponse(response)
        return
      }
      ensureOk(response)
    },
    [client, applyResponse],
  )

  const checkResetKey = useCallback(
    async (key: string) =>
      ensureData(await client.getPasswordResetInfo(key)).user,
    [client],
  )

  const confirmReset = useCallback(
    async (input: ConfirmPasswordResetInput) =>
      applyResponse(await client.resetPassword(input)),
    [client, applyResponse],
  )

  return { change, requestReset, checkResetKey, confirmReset }
}

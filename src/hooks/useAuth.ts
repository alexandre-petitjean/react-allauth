import { useCallback, useMemo } from 'react'
import { useAllauthContext } from './useAllauthContext'
import { ensureOk } from '../errors'
import type {
  AuthFlowResponse,
  AuthStatus,
  CodeRecipient,
  FlowState,
  LoginCredentials,
  ReauthenticateData,
  SignupData,
  User,
} from '../types'

export interface UseAuthResult {
  /** High-level authentication status. */
  status: AuthStatus
  /** The authenticated user, or `null`. */
  user: User | null
  /** The pending authentication flow, or `null` when none is required. */
  flow: FlowState | null
  /** Error from the initial session check, or `null`. */
  error: Error | null
  login(credentials: LoginCredentials): Promise<AuthFlowResponse>
  /** Extra keys of `data` are sent as is, for a custom signup form. */
  signup<T extends SignupData>(data: T): Promise<AuthFlowResponse>
  logout(): Promise<AuthFlowResponse>
  reauthenticate(data: ReauthenticateData): Promise<AuthFlowResponse>
  /**
   * Fetch the session again, e.g. when your own API answers that it is over.
   * Rejects on a network failure, without touching the known session.
   */
  refresh(): Promise<AuthFlowResponse>
  /**
   * Send a one-time login code by email, or by SMS with `{ phone }`; opens the
   * `login_by_code` flow.
   */
  requestLoginCode(recipient: string | CodeRecipient): Promise<AuthFlowResponse>
  /** Complete the `login_by_code` flow with the emailed code. */
  confirmLoginCode(code: string): Promise<AuthFlowResponse>
  /** Resend the pending login code. Throws when none is pending or rate limited. */
  resendLoginCode(): Promise<void>
  /**
   * Send a code to confirm the identity of the signed-in user, to one of the
   * `recipients` of the `reauthenticate_by_code` flow.
   */
  requestReauthenticationCode(recipient: string | CodeRecipient): Promise<void>
  /** Re-authenticate with the code sent by `requestReauthenticationCode`. */
  confirmReauthenticationCode(code: string): Promise<AuthFlowResponse>
  /** Resend that code. Throws when none is pending or rate limited. */
  resendReauthenticationCode(): Promise<void>
}

/** A plain string is an email address. */
function toRecipient(recipient: string | CodeRecipient): CodeRecipient {
  return typeof recipient === 'string' ? { email: recipient } : recipient
}

/** Derive the high-level status from the raw session envelope. */
function deriveStatus(
  session: AuthFlowResponse | null,
  error: Error | null,
): AuthStatus {
  // A failed initial check resolves to unauthenticated (with `error` set), never
  // a permanent loading state.
  if (!session) return error ? 'unauthenticated' : 'loading'
  if (!session.meta?.is_authenticated) return 'unauthenticated'
  return session.status === 200 ? 'authenticated' : 'reauthentication_required'
}

/** Resolve the pending-flow view from the advertised flows. */
function deriveFlow(session: AuthFlowResponse | null): FlowState | null {
  const pending = session?.data?.flows?.filter((flow) => flow.is_pending) ?? []
  return pending.length > 0 ? { current: pending[0], pending } : null
}

/** Core authentication: session state plus login/signup/logout/reauth. */
export function useAuth(): UseAuthResult {
  const { client, session, sessionError, applyResponse, refreshSession } =
    useAllauthContext()

  const login = useCallback(
    async (credentials: LoginCredentials) =>
      applyResponse(await client.login(credentials)),
    [client, applyResponse],
  )

  const signup = useCallback(
    async (data: SignupData) => applyResponse(await client.signup(data)),
    [client, applyResponse],
  )

  const logout = useCallback(
    async () => applyResponse(await client.logout()),
    [client, applyResponse],
  )

  const reauthenticate = useCallback(
    async (data: ReauthenticateData) =>
      applyResponse(await client.reauthenticate(data)),
    [client, applyResponse],
  )

  const requestLoginCode = useCallback(
    async (recipient: string | CodeRecipient) =>
      applyResponse(await client.requestLoginCode(toRecipient(recipient))),
    [client, applyResponse],
  )

  const confirmLoginCode = useCallback(
    async (code: string) => applyResponse(await client.confirmLoginCode(code)),
    [client, applyResponse],
  )

  // A resend reply is a bare 200 without session payload: applying it would
  // clobber the pending-flow state, so this is a mutation, not a flow method.
  const resendLoginCode = useCallback(async () => {
    ensureOk(await client.resendLoginCode())
  }, [client])

  // Same bare 200 as the resend: the reply says nothing about the session.
  const requestReauthenticationCode = useCallback(
    async (recipient: string | CodeRecipient) => {
      ensureOk(await client.requestReauthenticationCode(toRecipient(recipient)))
    },
    [client],
  )

  const confirmReauthenticationCode = useCallback(
    async (code: string) =>
      applyResponse(await client.confirmReauthenticationCode(code)),
    [client, applyResponse],
  )

  const resendReauthenticationCode = useCallback(async () => {
    ensureOk(await client.resendReauthenticationCode())
  }, [client])

  const flow = useMemo(() => deriveFlow(session), [session])

  return {
    status: deriveStatus(session, sessionError),
    user: session?.data?.user ?? null,
    flow,
    error: sessionError,
    login,
    signup,
    logout,
    reauthenticate,
    refresh: refreshSession,
    requestLoginCode,
    confirmLoginCode,
    resendLoginCode,
    requestReauthenticationCode,
    confirmReauthenticationCode,
    resendReauthenticationCode,
  }
}

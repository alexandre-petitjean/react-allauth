import { act, renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { server } from '../test/setup'
import { authenticatedSession, v1 } from '../test/handlers'
import { wrapper } from '../test/utils'
import { useAuth } from './useAuth'
import { useEmails } from './useEmails'

describe('useEmails', () => {
  it('lists emails and adds a new one', async () => {
    let emails = [{ email: 'a@example.com', verified: true, primary: true }]
    server.use(
      authenticatedSession(),
      http.get(`${v1}/account/email`, () =>
        HttpResponse.json({ status: 200, data: emails }),
      ),
      http.post(`${v1}/account/email`, async ({ request }) => {
        const body = (await request.json()) as { email: string }
        emails = [...emails, { email: body.email, verified: false, primary: false }]
        return HttpResponse.json({ status: 200, data: emails })
      }),
    )

    const { result } = renderHook(() => useEmails(), { wrapper })
    await waitFor(() => expect(result.current.emails).toHaveLength(1))

    await act(async () => {
      await result.current.add('b@example.com')
    })

    await waitFor(() => expect(result.current.emails).toHaveLength(2))
    expect(result.current.emails[1]?.email).toBe('b@example.com')
  })

  it('refetches after the user authenticates', async () => {
    server.use(
      http.get(`${v1}/account/email`, () =>
        HttpResponse.json({
          status: 200,
          data: [{ email: 'a@example.com', verified: true, primary: true }],
        }),
      ),
    )
    const { result } = renderHook(
      () => ({ auth: useAuth(), emails: useEmails() }),
      { wrapper },
    )
    // Unauthenticated: the data hook does not fetch.
    await waitFor(() => expect(result.current.auth.status).toBe('unauthenticated'))
    expect(result.current.emails.emails).toHaveLength(0)

    await act(async () => {
      await result.current.auth.login({
        email: 'alice@example.com',
        password: 'secret',
      })
    })

    // After login the data hook refetches automatically.
    await waitFor(() => expect(result.current.emails.emails).toHaveLength(1))
  })

  it('verifies an email by key', async () => {
    server.use(
      http.get(`${v1}/account/email`, () =>
        HttpResponse.json({ status: 200, data: [] }),
      ),
      http.post(`${v1}/auth/email/verify`, () =>
        HttpResponse.json(
          { status: 200, meta: { is_authenticated: true }, data: {} },
          { status: 200 },
        ),
      ),
    )

    const { result } = renderHook(() => useEmails(), { wrapper })

    const response = await act(() => result.current.verify('verify-key'))
    expect(response.status).toBe(200)
  })

  it('resends the pending signup verification email', async () => {
    let called = false
    server.use(
      http.post(`${v1}/auth/email/verify/resend`, () => {
        called = true
        return HttpResponse.json({ status: 200 })
      }),
    )

    const { result } = renderHook(() => useEmails(), { wrapper })

    await act(() => result.current.resendVerification())
    expect(called).toBe(true)
  })

  it('rejects resend when no verification is pending', async () => {
    server.use(
      http.post(`${v1}/auth/email/verify/resend`, () =>
        HttpResponse.json(
          { status: 409, errors: [{ message: 'Conflict.', code: 'conflict' }] },
          { status: 409 },
        ),
      ),
    )

    const { result } = renderHook(() => useEmails(), { wrapper })

    await expect(result.current.resendVerification()).rejects.toMatchObject({
      name: 'AllauthRequestError',
      status: 409,
    })
  })

  it('reads what a key verifies without using it', async () => {
    server.use(
      http.get(`${v1}/auth/email/verify`, ({ request }) => {
        expect(request.headers.get('X-Email-Verification-Key')).toBe('the-key')
        return HttpResponse.json({
          status: 200,
          data: { email: 'a@example.com', user: { id: 1, display: 'Alice' } },
          meta: { is_authenticating: true },
        })
      }),
    )
    const { result } = renderHook(() => useEmails(), { wrapper })

    await expect(result.current.checkKey('the-key')).resolves.toMatchObject({
      email: 'a@example.com',
      user: { display: 'Alice' },
      is_authenticating: true,
    })
  })

  it('reloads the list once an address of the account is verified', async () => {
    let verified = false
    server.use(
      authenticatedSession(),
      http.get(`${v1}/account/email`, () =>
        HttpResponse.json({
          status: 200,
          data: [{ email: 'a@example.com', verified, primary: true }],
        }),
      ),
      http.post(`${v1}/auth/email/verify`, () => {
        verified = true
        return HttpResponse.json({
          status: 200,
          data: { user: { id: 1, display: 'Alice' } },
          meta: { is_authenticated: true },
        })
      }),
    )
    const { result } = renderHook(() => useEmails(), { wrapper })
    await waitFor(() => expect(result.current.emails[0]?.verified).toBe(false))

    await act(() => result.current.verify('the-key'))

    expect(result.current.emails[0]?.verified).toBe(true)
  })
})

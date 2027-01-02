import { act, renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import { server } from '../test/setup'
import { authenticatedSession, v1 } from '../test/handlers'
import { wrapper } from '../test/utils'
import { useAuth } from './useAuth'
import { useSocialAuth } from './useSocialAuth'

const providersPath = `${v1}/account/providers`

function connection(uid: string, providerId = 'google') {
  return {
    uid,
    display: `Account ${uid}`,
    provider: { id: providerId, name: 'Google', flows: ['provider_redirect'] },
  }
}

describe('useSocialAuth', () => {
  it('lists connections and disconnects one', async () => {
    let connections = [connection('a'), connection('b')]
    server.use(
      authenticatedSession(),
      http.get(providersPath, () =>
        HttpResponse.json({ status: 200, data: connections }),
      ),
      http.delete(providersPath, async ({ request }) => {
        const body = (await request.json()) as { account: string }
        connections = connections.filter((c) => c.uid !== body.account)
        return HttpResponse.json({ status: 200, data: connections })
      }),
    )

    const { result } = renderHook(() => useSocialAuth(), { wrapper })
    await waitFor(() => expect(result.current.connections).toHaveLength(2))

    await act(async () => {
      await result.current.disconnect(result.current.connections[0]!)
    })

    await waitFor(() => expect(result.current.connections).toHaveLength(1))
    expect(result.current.connections[0]?.uid).toBe('b')
  })

  it('authenticates by token', async () => {
    let received: unknown
    server.use(
      http.get(providersPath, () => HttpResponse.json({ status: 200, data: [] })),
      http.post(`${v1}/auth/provider/token`, async ({ request }) => {
        received = await request.json()
        return HttpResponse.json(
          { status: 200, meta: { is_authenticated: true }, data: {} },
          { status: 200 },
        )
      }),
    )

    const { result } = renderHook(() => useSocialAuth(), { wrapper })

    const response = await act(() =>
      result.current.authenticateByToken('google', { client_id: 'abc', id_token: 'xyz' }),
    )

    expect(response.status).toBe(200)
    expect(received).toMatchObject({ provider: 'google', process: 'login' })
  })

  it('builds and submits a provider redirect form', async () => {
    server.use(
      http.get(providersPath, () => HttpResponse.json({ status: 200, data: [] })),
    )
    // The form is removed once submitted, so capture it from the submit call.
    const submitted: { form: HTMLFormElement | null } = { form: null }
    const submit = vi
      .spyOn(HTMLFormElement.prototype, 'submit')
      .mockImplementation(() => {
        submitted.form = document.querySelector('form')
      })

    const { result } = renderHook(() => useSocialAuth(), { wrapper })

    act(() => {
      result.current.redirectToProvider('google', 'https://app/callback', 'login')
    })

    expect(submit).toHaveBeenCalledOnce()
    expect(submitted.form?.action).toContain('/auth/provider/redirect')
    expect(
      (
        submitted.form?.querySelector('[name="provider"]') as
          | HTMLInputElement
          | null
      )?.value,
    ).toBe('google')
    expect(submitted.form?.querySelector('[name="csrfmiddlewaretoken"]')).toBeNull()
    expect(document.querySelector('form')).toBeNull()
    submit.mockRestore()
  })

  it('returns no connections without calling the API when anonymous', async () => {
    let called = false
    server.use(
      http.get(providersPath, () => {
        called = true
        return HttpResponse.json({ status: 200, data: [] })
      }),
    )

    const { result } = renderHook(() => useSocialAuth(), { wrapper })

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.connections).toEqual([])
    expect(called).toBe(false)
  })

  it('throws from disconnect and keeps connections on failure', async () => {
    server.use(
      authenticatedSession(),
      http.get(providersPath, () =>
        HttpResponse.json({ status: 200, data: [connection('a')] }),
      ),
      http.delete(providersPath, () =>
        HttpResponse.json(
          { status: 400, errors: [{ message: 'last account', code: 'invalid' }] },
          { status: 400 },
        ),
      ),
    )

    const { result } = renderHook(() => useSocialAuth(), { wrapper })
    await waitFor(() => expect(result.current.connections).toHaveLength(1))

    await expect(
      result.current.disconnect(result.current.connections[0]!),
    ).rejects.toMatchObject({ name: 'AllauthRequestError' })
    expect(result.current.connections).toHaveLength(1)
  })

  it('reads the pending signup, then completes it without a password', async () => {
    let received: unknown
    const pending = {
      user: { display: 'Alice' },
      account: connection('a', 'keycloak'),
      email: [{ email: 'a@example.com', verified: true, primary: true }],
    }
    server.use(
      http.get(`${v1}/auth/provider/signup`, () =>
        HttpResponse.json({ status: 200, data: pending }),
      ),
      http.post(`${v1}/auth/provider/signup`, async ({ request }) => {
        received = await request.json()
        return HttpResponse.json({
          status: 200,
          data: { user: { id: 1, display: 'Alice' } },
          meta: { is_authenticated: true },
        })
      }),
      http.get(providersPath, () => HttpResponse.json({ status: 200, data: [] })),
    )
    const { result } = renderHook(() => useSocialAuth(), { wrapper })

    const signup = await act(() => result.current.getPendingSignup())
    expect(signup).toEqual(pending)
    await act(() => result.current.providerSignup({ email: signup.email[0]!.email }))

    expect(received).toEqual({ email: 'a@example.com' })
  })

  it('shows an account connected by token', async () => {
    let connections: ReturnType<typeof connection>[] = []
    server.use(
      authenticatedSession(),
      http.get(providersPath, () =>
        HttpResponse.json({ status: 200, data: connections }),
      ),
      http.post(`${v1}/auth/provider/token`, () => {
        connections = [connection('a')]
        return HttpResponse.json({
          status: 200,
          data: { user: { id: 1, display: 'Alice' } },
          meta: { is_authenticated: true },
        })
      }),
    )
    // The session decides which list to load, so wait for it.
    const { result } = renderHook(
      () => ({ auth: useAuth(), social: useSocialAuth() }),
      { wrapper },
    )
    await waitFor(() => expect(result.current.auth.status).toBe('authenticated'))

    await act(() =>
      result.current.social.authenticateByToken(
        'google',
        { client_id: 'abc', id_token: 'xyz' },
        'connect',
      ),
    )

    expect(result.current.social.connections).toHaveLength(1)
  })
})

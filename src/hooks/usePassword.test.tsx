import { act, renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { AllauthRequestError } from '../errors'
import { server } from '../test/setup'
import { authenticatedSession, v1 } from '../test/handlers'
import { wrapper } from '../test/utils'
import { useAuth } from './useAuth'
import { usePassword } from './usePassword'

describe('usePassword', () => {
  it('changes the password', async () => {
    let received: unknown
    server.use(
      http.post(`${v1}/account/password/change`, async ({ request }) => {
        received = await request.json()
        return HttpResponse.json({ status: 200 })
      }),
    )
    const { result } = renderHook(() => usePassword(), { wrapper })

    await act(async () => {
      await result.current.change({
        current_password: 'old',
        new_password: 'new-secret',
      })
    })

    expect(received).toEqual({ current_password: 'old', new_password: 'new-secret' })
  })

  it('throws AllauthRequestError on a failed change', async () => {
    server.use(
      http.post(`${v1}/account/password/change`, () =>
        HttpResponse.json(
          {
            status: 400,
            errors: [{ message: 'Too short.', code: 'min_length', param: 'new_password' }],
          },
          { status: 400 },
        ),
      ),
    )
    const { result } = renderHook(() => usePassword(), { wrapper })

    await expect(
      result.current.change({ current_password: 'old', new_password: 'x' }),
    ).rejects.toBeInstanceOf(AllauthRequestError)
  })

  it('requests a password reset', async () => {
    let received: unknown
    server.use(
      http.post(`${v1}/auth/password/request`, async ({ request }) => {
        received = await request.json()
        return HttpResponse.json({ status: 200 })
      }),
    )
    const { result } = renderHook(() => usePassword(), { wrapper })

    await act(async () => {
      await result.current.requestReset('me@example.com')
    })

    expect(received).toEqual({ email: 'me@example.com' })
  })

  it('confirms a password reset', async () => {
    server.use(
      http.post(`${v1}/auth/password/reset`, () =>
        HttpResponse.json(
          { status: 200, meta: { is_authenticated: true }, data: {} },
          { status: 200 },
        ),
      ),
    )
    const { result } = renderHook(() => usePassword(), { wrapper })

    const response = await act(() =>
      result.current.confirmReset({ key: 'reset-key', password: 'new-secret' }),
    )

    expect(response.status).toBe(200)
  })

  it.each([
    ['ends the session when the backend did', false, 'unauthenticated'],
    ['keeps the session on a re-authentication request', true, 'authenticated'],
  ])('%s', async (_name, isAuthenticated, status) => {
    server.use(
      authenticatedSession(),
      http.post(`${v1}/account/password/change`, () =>
        HttpResponse.json(
          { status: 401, data: { flows: [] }, meta: { is_authenticated: isAuthenticated } },
          { status: 401 },
        ),
      ),
    )
    const { result } = renderHook(
      () => ({ auth: useAuth(), password: usePassword() }),
      { wrapper },
    )
    await waitFor(() => expect(result.current.auth.status).toBe('authenticated'))

    await act(async () => {
      await expect(
        result.current.password.change({ current_password: 'old', new_password: 'new' }),
      ).rejects.toMatchObject({ status: 401 })
    })
    expect(result.current.auth.status).toBe(status)
  })

  it('opens the reset-by-code flow instead of throwing on its 401', async () => {
    server.use(
      http.post(`${v1}/auth/password/request`, () =>
        HttpResponse.json(
          {
            status: 401,
            data: { flows: [{ id: 'password_reset_by_code', is_pending: true }] },
            meta: { is_authenticated: false },
          },
          { status: 401 },
        ),
      ),
    )
    const { result } = renderHook(
      () => ({ auth: useAuth(), password: usePassword() }),
      { wrapper },
    )
    await waitFor(() => expect(result.current.auth.status).toBe('unauthenticated'))

    await act(() => result.current.password.requestReset('me@example.com'))

    expect(result.current.auth.flow?.current?.id).toBe('password_reset_by_code')
  })

  it('checks a reset key, sent in a header', async () => {
    server.use(
      http.get(`${v1}/auth/password/reset`, ({ request }) =>
        request.headers.get('X-Password-Reset-Key') === 'good'
          ? HttpResponse.json({ status: 200, data: { user: { id: 1, display: 'Alice' } } })
          : HttpResponse.json(
              { status: 400, errors: [{ message: 'Invalid.', code: 'invalid', param: 'key' }] },
              { status: 400 },
            ),
      ),
    )
    const { result } = renderHook(() => usePassword(), { wrapper })

    await expect(result.current.checkResetKey('good')).resolves.toMatchObject({
      display: 'Alice',
    })
    await expect(result.current.checkResetKey('bad')).rejects.toMatchObject({
      name: 'AllauthRequestError',
      status: 400,
    })
  })

  it('sets a first password without a current one', async () => {
    let received: unknown
    server.use(
      http.post(`${v1}/account/password/change`, async ({ request }) => {
        received = await request.json()
        return HttpResponse.json({ status: 200 })
      }),
    )
    const { result } = renderHook(() => usePassword(), { wrapper })

    await act(() => result.current.change({ new_password: 'first-secret' }))

    expect(received).toEqual({ new_password: 'first-secret' })
  })
})

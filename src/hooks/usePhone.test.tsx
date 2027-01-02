import { act, renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { server } from '../test/setup'
import { authenticatedSession, v1 } from '../test/handlers'
import { wrapper } from '../test/utils'
import { useAuth } from './useAuth'
import { usePhone } from './usePhone'

const OLD = '+33600000001'
const NEW = '+33600000002'

const signedIn = {
  status: 200,
  data: { user: { id: 1, display: 'Alice' } },
  meta: { is_authenticated: true },
}

describe('usePhone', () => {
  it('keeps the current number until the new one is verified', async () => {
    let current = OLD
    const received: unknown[] = []
    server.use(
      authenticatedSession(),
      http.get(`${v1}/account/phone`, () =>
        HttpResponse.json({ status: 200, data: [{ phone: current, verified: true }] }),
      ),
      http.post(`${v1}/account/phone`, async ({ request }) => {
        received.push(await request.json())
        return HttpResponse.json(
          { status: 202, data: [{ phone: NEW, verified: false }] },
          { status: 202 },
        )
      }),
      http.post(`${v1}/auth/phone/verify`, async ({ request }) => {
        received.push(await request.json())
        current = NEW
        return HttpResponse.json(signedIn)
      }),
    )
    const { result } = renderHook(() => usePhone(), { wrapper })
    await waitFor(() => expect(result.current.phone?.phone).toBe(OLD))

    await act(() => result.current.change(NEW))
    expect(result.current.phone?.phone).toBe(OLD)

    await act(() => result.current.verify('123456'))
    expect(result.current.phone).toEqual({ phone: NEW, verified: true })
    expect(received).toEqual([{ phone: NEW }, { code: '123456' }])
  })

  it('completes a pending signup', async () => {
    server.use(
      http.post(`${v1}/auth/phone/verify`, () => HttpResponse.json(signedIn)),
      http.get(`${v1}/account/phone`, () =>
        HttpResponse.json({ status: 200, data: [{ phone: OLD, verified: true }] }),
      ),
    )
    const { result } = renderHook(() => ({ auth: useAuth(), phone: usePhone() }), {
      wrapper,
    })
    await waitFor(() => expect(result.current.auth.status).toBe('unauthenticated'))
    expect(result.current.phone.phone).toBeNull()

    await act(() => result.current.phone.verify('123456'))

    expect(result.current.auth.status).toBe('authenticated')
    await waitFor(() => expect(result.current.phone.phone?.phone).toBe(OLD))
  })

  it('throws when a change or a resend is refused', async () => {
    server.use(
      http.post(`${v1}/account/phone`, () =>
        HttpResponse.json(
          { status: 400, errors: [{ message: 'Same.', code: 'same_as_current', param: 'phone' }] },
          { status: 400 },
        ),
      ),
      http.post(`${v1}/auth/phone/verify/resend`, () =>
        HttpResponse.json({ status: 409 }, { status: 409 }),
      ),
    )
    const { result } = renderHook(() => usePhone(), { wrapper })

    await expect(result.current.change(OLD)).rejects.toMatchObject({ status: 400 })
    await expect(result.current.resendCode()).rejects.toMatchObject({ status: 409 })
  })
})

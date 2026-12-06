import { afterEach, describe, expect, it, vi } from 'vitest'
import { isLogin } from '@/utils/auth'

afterEach(() => {
  sessionStorage.clear()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.resetModules()
})

describe('dev admin login', () => {
  it('creates a local session for admin/admin and skips the backend on logout', async () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    const { isDevSession, logout, passwordLogin } = await import('../auth')
    await passwordLogin('admin', 'admin')
    expect(isDevSession()).toBe(true)
    expect(isLogin()).toBe(true)
    await logout()
    expect(fetch).not.toHaveBeenCalled()
    expect(isLogin()).toBe(false)
  })

  it('stores the backend credential and clears it on logout', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(
      async () =>
        new Response(
          JSON.stringify({
            code: 'success',
            message: '',
            data: { access_token: 'real-token', expire_at: Math.floor(Date.now() / 1000) + 3600 },
          }),
        ),
    )
    vi.stubGlobal('fetch', fetch)
    const { isDevSession, logout, passwordLogin } = await import('../auth')
    await passwordLogin('user@example.com', 'secret')
    expect(isLogin()).toBe(true)
    expect(isDevSession()).toBe(false)
    await logout()
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(new Headers(fetch.mock.calls[1][1]?.headers).get('Authorization')).toBe(
      'Bearer real-token',
    )
    expect(isLogin()).toBe(false)
  })

  it('is disabled outside the dev server', async () => {
    vi.stubEnv('DEV', false)
    const fetch = vi.fn(
      async () =>
        new Response(JSON.stringify({ code: 'fail', message: 'Invalid credentials', data: {} })),
    )
    vi.stubGlobal('fetch', fetch)
    const { isDevSession, passwordLogin } = await import('../auth')
    await expect(passwordLogin('admin', 'admin')).rejects.toThrow('Invalid credentials')
    expect(fetch).toHaveBeenCalledOnce()
    expect(isDevSession()).toBe(false)
  })
})

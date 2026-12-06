import { afterEach, describe, expect, it, vi } from 'vitest'
import { get, post, ssePost } from '../request'
import { isLogin, SESSION_CLEARED_EVENT, setCredential } from '../auth'

const signIn = () =>
  setCredential({ access_token: 'test-token', expire_at: Math.floor(Date.now() / 1000) + 3600 })

afterEach(() => {
  sessionStorage.clear()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const json = (value: unknown) => new Response(JSON.stringify(value))

describe('request', () => {
  it('sends cookies and resolves the JSON body when the code is success', async () => {
    const fetch = vi.fn().mockResolvedValue(json({ code: 'success', message: '', data: 1 }))
    vi.stubGlobal('fetch', fetch)
    await expect(get('/test')).resolves.toEqual({ code: 'success', message: '', data: 1 })
    const [url, options] = fetch.mock.calls[0]
    expect(url).toBe('/api/test')
    expect(options.credentials).toBe('include')
    expect(options.method).toBe('GET')
  })

  it('sends the access token as a Bearer header without changing the shared headers', async () => {
    signIn()
    const fetch = vi.fn<typeof globalThis.fetch>(async () => json({ code: 'success' }))
    vi.stubGlobal('fetch', fetch)
    await get('/test')
    sessionStorage.clear()
    await get('/test')
    expect(new Headers(fetch.mock.calls[0][1]?.headers).get('Authorization')).toBe(
      'Bearer test-token',
    )
    expect(new Headers(fetch.mock.calls[1][1]?.headers).has('Authorization')).toBe(false)
  })

  it('signs the user out when the backend rejects the token', async () => {
    signIn()
    const signedOut = vi.fn()
    window.addEventListener(SESSION_CLEARED_EVENT, signedOut)
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ code: 'unauthorized', message: 'Expired' }), {
          status: 401,
        }),
      ),
    )
    await expect(get('/test')).rejects.toThrow('Expired')
    window.removeEventListener(SESSION_CLEARED_EVENT, signedOut)
    expect(isLogin()).toBe(false)
    expect(signedOut).toHaveBeenCalledOnce()
  })

  it('rejects with the backend message when the code is not success', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ code: 'fail', message: 'Denied' })))
    await expect(get('/test')).rejects.toThrow('Denied')
  })

  it('appends encoded GET params to an existing query string', async () => {
    const fetch = vi.fn().mockResolvedValue(json({ code: 'success' }))
    vi.stubGlobal('fetch', fetch)
    await get('/test?existing=1', { params: { q: 'hello world' } })
    expect(fetch.mock.calls[0][0]).toBe('/api/test?existing=1&q=hello%20world')
  })

  it('JSON-encodes the POST body', async () => {
    const fetch = vi.fn().mockResolvedValue(json({ code: 'success' }))
    vi.stubGlobal('fetch', fetch)
    await post('/test', { body: { a: 1 } })
    expect(fetch.mock.calls[0][1].method).toBe('POST')
    expect(fetch.mock.calls[0][1].body).toBe('{"a":1}')
  })

  it('rejects when the request takes longer than 100 seconds', async () => {
    vi.useFakeTimers()
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => {})),
    )
    await Promise.all([
      expect(get('/test')).rejects.toBe('Request timed out'),
      vi.advanceTimersByTimeAsync(100000),
    ])
  })
})

describe('ssePost', () => {
  it('emits each event once both its event and data lines have arrived', async () => {
    const body = 'event: agent_message\ndata: {"answer":"Hi"}\n\n'
    const fetch = vi.fn().mockResolvedValue(new Response(body))
    vi.stubGlobal('fetch', fetch)
    const onData = vi.fn()
    await ssePost('/chat', { body: { query: 'Hello' } }, onData)
    await vi.waitFor(() => expect(onData).toHaveBeenCalledOnce())
    expect(onData).toHaveBeenCalledWith({ event: 'agent_message', data: { answer: 'Hi' } })
    expect(fetch.mock.calls[0][1].method).toBe('POST')
    expect(fetch.mock.calls[0][1].body).toBe('{"query":"Hello"}')
  })

  it('sends the Bearer header and signs out on a 401', async () => {
    signIn()
    const fetch = vi.fn().mockResolvedValue(new Response('', { status: 401 }))
    vi.stubGlobal('fetch', fetch)
    await expect(ssePost('/chat', {}, vi.fn())).rejects.toThrow('Network request failed')
    expect(new Headers(fetch.mock.calls[0][1]?.headers).get('Authorization')).toBe(
      'Bearer test-token',
    )
    expect(isLogin()).toBe(false)
  })

  it('throws when the response is not OK', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 500 })))
    await expect(ssePost('/chat', {}, vi.fn())).rejects.toThrow('Network request failed')
  })
})

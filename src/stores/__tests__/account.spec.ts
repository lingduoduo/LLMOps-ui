import { afterEach, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useAccountStore } from '../account'

afterEach(() => {
  sessionStorage.clear()
  vi.unstubAllGlobals()
})

const account = { id: 'user', name: 'User', email: 'user@example.com', avatar: '' }

it('loads the account from the backend', async () => {
  setActivePinia(createPinia())
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () => new Response(JSON.stringify({ code: 'success', message: '', data: account })),
    ),
  )
  const store = useAccountStore()
  await store.load()
  expect(store.account).toEqual(account)
})

it('rejects an invalid account response without storing it', async () => {
  setActivePinia(createPinia())
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify({ code: 'success', message: '', data: {} }))),
  )
  const store = useAccountStore()
  await expect(store.load()).rejects.toThrow('invalid account response')
  expect(store.account).toBeNull()
})

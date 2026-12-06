import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import type { App } from 'vue'

let app: App | undefined
beforeEach(() => {
  // The router guard loads the account on the first protected page.
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            code: 'success',
            message: '',
            data: { id: 'id', name: 'Test', email: 'test@example.com', avatar: '' },
          }),
        ),
    ),
  )
})
afterEach(() => {
  vi.unstubAllGlobals()
  app?.unmount()
  document.body.innerHTML = ''
  sessionStorage.clear()
  vi.resetModules()
})

it('registers Arco components and icons globally and mounts the app', async () => {
  document.body.innerHTML = '<div id="app"></div>'
  app = (await import('@/main')).default
  const { default: router } = await import('@/router')
  await router.isReady()
  await flushPromises()

  expect(app.component('AButton')).toBeDefined()
  expect(app.component('AAvatar')).toBeDefined()
  expect(app.component('IconUser')).toBeDefined()
  // isLogin() always returns true for now, so the root URL opens the home page.
  expect(router.currentRoute.value.name).toBe('pages-home')
})

it('renders Arco components used by templates', async () => {
  document.body.innerHTML = '<div id="app"></div>'
  app = (await import('@/main')).default
  const { default: router } = await import('@/router')
  await router.push('/about')
  await flushPromises()

  expect(document.querySelector('.about .arco-btn-primary')?.textContent).toContain(
    'Register/Login',
  )
  expect(document.querySelector('.about .arco-avatar svg.arco-icon-user')).not.toBeNull()
})

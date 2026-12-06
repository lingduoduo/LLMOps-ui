import { afterEach, expect, it, vi } from 'vitest'
import {
  clearCredential,
  getAccessToken,
  isLogin,
  SESSION_CLEARED_EVENT,
  setCredential,
} from '../auth'

const now = () => Math.floor(Date.now() / 1000)

afterEach(() => localStorage.clear())

it('is logged in with an unexpired credential and logged out after clearing it', () => {
  expect(isLogin()).toBe(false)
  setCredential({ access_token: 'token', expire_at: now() + 60 })
  expect(isLogin()).toBe(true)
  expect(getAccessToken()).toBe('token')
  clearCredential()
  expect(isLogin()).toBe(false)
})

it('treats an expired or corrupt stored credential as logged out and removes it', () => {
  localStorage.setItem('llmops.credential', JSON.stringify({ access_token: 't', expire_at: 1 }))
  expect(isLogin()).toBe(false)
  expect(localStorage.getItem('llmops.credential')).toBeNull()
  localStorage.setItem('llmops.credential', '{not json')
  expect(isLogin()).toBe(false)
})

it('refuses to store an invalid or expired credential', () => {
  expect(() => setCredential({ access_token: '', expire_at: now() + 60 })).toThrow()
  expect(() => setCredential({ access_token: 't', expire_at: now() - 1 })).toThrow()
  expect(isLogin()).toBe(false)
})

it('keeps the credential across tabs and ends the session when another tab signs out', () => {
  setCredential({ access_token: 'token', expire_at: now() + 60 })
  expect(localStorage.getItem('llmops.credential')).toContain('token')
  const signedOut = vi.fn()
  window.addEventListener(SESSION_CLEARED_EVENT, signedOut)
  window.dispatchEvent(
    new StorageEvent('storage', { key: 'llmops.credential', oldValue: 'x', newValue: 'y' }),
  )
  expect(signedOut).not.toHaveBeenCalled()
  window.dispatchEvent(new StorageEvent('storage', { key: 'llmops.credential', newValue: null }))
  window.removeEventListener(SESSION_CLEARED_EVENT, signedOut)
  expect(signedOut).toHaveBeenCalledOnce()
})

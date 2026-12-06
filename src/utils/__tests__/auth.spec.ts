import { afterEach, expect, it } from 'vitest'
import { clearCredential, getAccessToken, isLogin, setCredential } from '../auth'

const now = () => Math.floor(Date.now() / 1000)

afterEach(() => sessionStorage.clear())

it('is logged in with an unexpired credential and logged out after clearing it', () => {
  expect(isLogin()).toBe(false)
  setCredential({ access_token: 'token', expire_at: now() + 60 })
  expect(isLogin()).toBe(true)
  expect(getAccessToken()).toBe('token')
  clearCredential()
  expect(isLogin()).toBe(false)
})

it('treats an expired or corrupt stored credential as logged out and removes it', () => {
  sessionStorage.setItem('llmops.credential', JSON.stringify({ access_token: 't', expire_at: 1 }))
  expect(isLogin()).toBe(false)
  expect(sessionStorage.getItem('llmops.credential')).toBeNull()
  sessionStorage.setItem('llmops.credential', '{not json')
  expect(isLogin()).toBe(false)
})

it('refuses to store an invalid or expired credential', () => {
  expect(() => setCredential({ access_token: '', expire_at: now() + 60 })).toThrow()
  expect(() => setCredential({ access_token: 't', expire_at: now() - 1 })).toThrow()
  expect(isLogin()).toBe(false)
})

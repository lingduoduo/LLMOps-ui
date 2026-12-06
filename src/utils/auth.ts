// The login credential returned by POST /auth/password-login
export type Credential = { access_token: string; expire_at: number }

const CREDENTIAL_KEY = 'llmops.credential'
// Fired when the credential is cleared, so the router can send the user to the login page
export const SESSION_CLEARED_EVENT = 'llmops:session-cleared'

const isValid = (credential: Credential | null): credential is Credential =>
  !!credential &&
  typeof credential.access_token === 'string' &&
  credential.access_token !== '' &&
  Number.isFinite(credential.expire_at) &&
  credential.expire_at > Date.now() / 1000

// Store the credential for this browser tab
export const setCredential = (credential: Credential) => {
  if (!isValid(credential)) {
    throw new Error('The server returned an invalid or expired login credential.')
  }
  sessionStorage.setItem(CREDENTIAL_KEY, JSON.stringify(credential))
}

// Remove the credential and tell the app the session has ended
export const clearCredential = () => {
  sessionStorage.removeItem(CREDENTIAL_KEY)
  window.dispatchEvent(new Event(SESSION_CLEARED_EVENT))
}

// Return the access token, or null when there is none or it has expired
export const getAccessToken = (): string | null => {
  let credential: Credential | null = null
  try {
    credential = JSON.parse(sessionStorage.getItem(CREDENTIAL_KEY) || 'null')
  } catch {
    // Corrupt browser state counts as signed out.
  }
  if (isValid(credential)) return credential.access_token
  sessionStorage.removeItem(CREDENTIAL_KEY)
  return null
}

// Check whether the user is logged in
export const isLogin = () => getAccessToken() !== null

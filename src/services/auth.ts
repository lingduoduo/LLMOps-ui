import { post } from '@/utils/request'
import type { BaseResponse } from '@/models/base'
import type { GetCurrentUserResponse } from '@/models/account'

// Local development only: `import.meta.env.DEV` is false in production builds, so this
// account cannot be used outside the Vite dev server and is dropped from the bundle.
export const DEV_LOGIN_ENABLED = import.meta.env.DEV
const DEV_USERNAME = 'admin'
const DEV_PASSWORD = 'admin'
const DEV_SESSION_KEY = 'llmops.dev-session'
export const DEV_ACCOUNT: GetCurrentUserResponse['data'] = {
  id: 'dev-admin',
  name: 'Admin (dev)',
  email: 'admin@localhost',
  avatar: '',
}

export const isDevSession = () =>
  DEV_LOGIN_ENABLED && sessionStorage.getItem(DEV_SESSION_KEY) === 'true'

export const endDevSession = () => sessionStorage.removeItem(DEV_SESSION_KEY)

export const passwordLogin = async (email: string, password: string) => {
  if (DEV_LOGIN_ENABLED && email === DEV_USERNAME && password === DEV_PASSWORD) {
    sessionStorage.setItem(DEV_SESSION_KEY, 'true')
    return
  }
  // The backend keeps the session in a cookie, which every request sends.
  await post<BaseResponse<unknown>>('/auth/password-login', { body: { email, password } })
}

export const logout = async () => {
  if (isDevSession()) {
    endDevSession()
    return
  }
  await post<BaseResponse<null>>('/auth/logout')
}

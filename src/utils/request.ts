/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars */
import { Message } from '@arco-design/web-vue'
import { apiPrefix, httpCode } from '@/config'
import { clearCredential, getAccessToken } from '@/utils/auth'

// 1. Timeout is 100s
const TIME_OUT = 100000

// 2. Base configuration
const baseFetchOptions = {
  method: 'GET',
  mode: 'cors',
  credentials: 'include',
  headers: new Headers({
    'Content-Type': 'application/json',
  }),
  redirect: 'follow',
}

// Copy the headers and add the access token, so the shared base headers are never changed
const withAuthorization = (headers?: HeadersInit) => {
  const result = new Headers(headers)
  const accessToken = getAccessToken()
  if (accessToken) result.set('Authorization', `Bearer ${accessToken}`)
  return result
}

// 3. fetch option types
type FetchOptionType = Omit<RequestInit, 'body'> & {
  params?: Record<string, any>
  body?: BodyInit | Record<string, any> | null
}

// 4. Wrap the base fetch request
const baseFetch = <T>(url: string, fetchOptions: FetchOptionType): Promise<T> => {
  // 5. Merge all configuration options
  const options: typeof baseFetchOptions & FetchOptionType = Object.assign(
    {},
    baseFetchOptions,
    fetchOptions,
  )
  options.headers = withAuthorization(options.headers)

  // 6. Build the URL
  let urlWithPrefix = `${apiPrefix}${url.startsWith('/') ? url : `/${url}`}`

  // 7. Destructure the request method, params and body
  const { method, params, body } = options

  // 8. If the request is GET and params were passed
  if (method === 'GET' && params) {
    const paramsArray: string[] = []
    Object.keys(params).forEach((key) => {
      paramsArray.push(`${key}=${encodeURIComponent(params[key])}`)
    })
    if (urlWithPrefix.search(/\?/) === -1) {
      urlWithPrefix += `?${paramsArray.join('&')}`
    } else {
      urlWithPrefix += `&${paramsArray.join('&')}`
    }

    delete options.params
  }

  // 9. Handle the data sent by POST
  if (body) {
    options.body = JSON.stringify(body)
  }

  // 10. Start two Promises at once (two operations; whichever returns first wins)
  return Promise.race([
    // 11. Use a timer to detect a timeout
    new Promise((resolve, reject) => {
      setTimeout(() => {
        reject('Request timed out')
      }, TIME_OUT)
    }),
    // 12. Send the normal request
    new Promise((resolve, reject) => {
      globalThis
        .fetch(urlWithPrefix, options as RequestInit)
        .then(async (res) => {
          const json = await res.json()
          if (json.code === httpCode.success) {
            resolve(json)
          } else {
            // The token was rejected (expired or revoked), so sign the user out
            if (json.code === httpCode.unauthorized) clearCredential()
            Message.error(json.message)
            reject(new Error(json.message))
          }
        })
        .catch((err) => {
          Message.error(err.message)
          reject(err)
        })
    }),
  ]) as Promise<T>
}

// 5. Wrap a POST-based SSE (streaming event response) request
export const ssePost = async (
  url: string,
  fetchOptions: FetchOptionType,
  onData: (data: { [key: string]: any }) => void,
) => {
  // 5.1 Build the base fetch request configuration
  const options = Object.assign({}, baseFetchOptions, { method: 'POST' }, fetchOptions)
  options.headers = withAuthorization(options.headers)

  // 5.2 Build the request URL
  const urlWithPrefix = `${apiPrefix}${url.startsWith('/') ? url : `/${url}`}`

  // 5.3 Destructure the body and process its data
  const { body } = fetchOptions
  if (body) options.body = JSON.stringify(body)

  // 5.4 Send the fetch request and handle the streaming event response
  const response = await globalThis.fetch(urlWithPrefix, options as RequestInit)
  if (response.status === 401) clearCredential()
  return handleStream(response, onData)
}

const handleStream = (response: Response, onData: (data: { [key: string]: any }) => void) => {
  // 1. Check that the network request succeeded
  if (!response.ok) throw new Error('Network request failed')

  // 2. Create the reader and decoder
  const reader = response.body?.getReader()
  const decoder = new TextDecoder('utf-8')
  let buffer = ''

  // 3. Build the read function that reads the data
  const read = () => {
    let hasError = false
    reader?.read().then((result: any) => {
      if (result.done) return

      buffer += decoder.decode(result.value, { stream: true })
      const lines = buffer.split('\n')

      let event = ''
      let data = ''

      try {
        lines.forEach((line) => {
          line = line.trim()
          if (line.startsWith('event:')) {
            event = line.slice(6).trim()
          } else if (line.startsWith('data:')) {
            data = line.slice(5).trim()
          }

          // Each event ends with a blank line; only when both event and data are present has one streaming event been fully received
          if (line === '') {
            if (event !== '' && data !== '') {
              onData({
                event: event,
                data: JSON.parse(data),
              })
              event = ''
              data = ''
            }
          }
        })
        buffer = lines.pop() || ''
      } catch (e) {
        hasError = true
      }

      if (!hasError) read()
    })
  }

  // 4. Call read to start fetching the data
  read()
}

export const upload = <T>(url: string, options: Record<string, any> = {}): Promise<T> => {
  // 1. Build the request URL
  const urlWithPrefix = `${apiPrefix}${url.startsWith('/') ? url : `/${url}`}`

  // 2. Build the xhr request configuration
  const defaultOptions = {
    method: 'POST',
    url: urlWithPrefix,
    headers: {},
    data: {},
  }
  options = {
    ...defaultOptions,
    ...options,
    headers: { ...defaultOptions.headers, ...options.headers },
  }
  const accessToken = getAccessToken()
  if (accessToken) options.headers.Authorization = `Bearer ${accessToken}`

  // 3. Create a promise and upload the file with xhr
  return new Promise((resolve, reject) => {
    // 4. Create the xhr instance
    const xhr = new XMLHttpRequest()

    // 5. Open the xhr request and set the headers
    xhr.open(options.method, options.url)
    for (const key in options.headers) {
      xhr.setRequestHeader(key, options.headers[key])
    }

    // 6. Set the xhr response type and send credentials (e.g. cookies)
    xhr.withCredentials = true
    xhr.responseType = 'json'

    // 7. Listen for xhr state changes and return the data
    xhr.onreadystatechange = () => {
      // 8. readyState 4 means the transfer has finished (success or failure)
      if (xhr.readyState === 4) {
        // 9. Check the status code; HTTP 200 means the request succeeded
        if (xhr.status === 200) {
          resolve(xhr.response)
        } else {
          if (xhr.status === 401) clearCredential()
          reject(xhr)
        }
      }
    }

    // 10. Add the xhr progress listener
    xhr.upload.onprogress = options.onprogress

    // 11. Send the request
    xhr.send(options.data)
  })
}

export const request = <T>(url: string, options = {}) => {
  return baseFetch<T>(url, options)
}

export const get = <T>(url: string, options = {}) => {
  return request<T>(url, Object.assign({}, options, { method: 'GET' }))
}

export const post = <T>(url: string, options = {}) => {
  return request<T>(url, Object.assign({}, options, { method: 'POST' }))
}

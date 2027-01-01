import { AllauthRequestError, type AllauthError } from 'react-allauth'

/** Errors to display for anything a hook method threw. */
export function errorsFrom(caught: unknown): AllauthError[] {
  if (caught instanceof AllauthRequestError && caught.errors.length > 0) {
    return caught.errors
  }
  const message = caught instanceof Error ? caught.message : String(caught)
  return [{ message, code: 'request_failed' }]
}

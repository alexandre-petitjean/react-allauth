// Public entry point for the react-allauth library.

// Provider
export * from './AllauthProvider'

// Client, for code outside React such as a router loader
export { AllauthClient } from './client'
export type { AllauthClientOptions } from './client'

// Errors
export { AllauthRequestError, AllauthTransportError } from './errors'

// Hooks
export * from './hooks/useAuth'
export * from './hooks/usePassword'
export * from './hooks/useEmails'
export * from './hooks/usePhone'
export * from './hooks/useMFA'
export * from './hooks/useWebAuthn'
export * from './hooks/useSocialAuth'
export * from './hooks/useSessions'
export * from './hooks/useConfig'

// Types
export type * from './types'

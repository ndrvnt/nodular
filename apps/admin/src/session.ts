type SessionExpiredHandler = () => void

let sessionExpiredHandler: SessionExpiredHandler | undefined

export function setSessionExpiredHandler(handler: SessionExpiredHandler | undefined): void {
  sessionExpiredHandler = handler
}

export function notifySessionExpired(): void {
  sessionExpiredHandler?.()
}

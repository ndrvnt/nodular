import { Component, type ErrorInfo, type ReactNode } from 'react'

interface ErrorBoundaryProps {
  readonly children: ReactNode
}

interface ErrorBoundaryState {
  readonly hasError: boolean
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public override state: ErrorBoundaryState = { hasError: false }

  public static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true }
  }

  public override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Nodular admin rendering error', error, info)
  }

  public override render(): ReactNode {
    if (!this.state.hasError) return this.props.children

    return (
      <main className="error-boundary" role="alert">
        <div className="panel">
          <div className="eyebrow">NODULAR ADMIN</div>
          <h1>Si è verificato un errore</h1>
          <p className="muted">
            Ricarica il pannello per riprovare. Le bozze già salvate non vengono modificate.
          </p>
          <button type="button" onClick={() => window.location.reload()}>
            Ricarica pannello
          </button>
        </div>
      </main>
    )
  }
}

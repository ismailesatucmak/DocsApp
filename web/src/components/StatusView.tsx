import './status.css'

interface StatusViewProps {
  kind: 'loading' | 'error' | 'unsupported'
  title: string
  message?: string
}

function AlertIcon() {
  return (
    <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20Zm0 13.5a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5ZM12 6a1 1 0 0 0-1 1v6a1 1 0 1 0 2 0V7a1 1 0 0 0-1-1Z"
      />
    </svg>
  )
}

export function StatusView({ kind, title, message }: StatusViewProps) {
  if (kind === 'loading') {
    return (
      <div className="status" role="status" aria-live="polite">
        <div className="status__bar" aria-hidden="true" />
        <div className="status__skeleton" aria-hidden="true">
          <span />
          <span />
          <span />
          <span className="short" />
        </div>
        <p className="status__label">{title}</p>
        {message && <p className="status__message">{message}</p>}
      </div>
    )
  }

  return (
    <div className="status status--centered" role="alert">
      <div className={`status__icon status__icon--${kind}`}>
        <AlertIcon />
      </div>
      <h1 className="status__title">{title}</h1>
      {message && <p className="status__message">{message}</p>}
    </div>
  )
}

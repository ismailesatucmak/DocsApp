import { useState, type FormEvent } from 'react'
import './password.css'

interface PasswordFormProps {
  /** The last password was rejected. */
  wrong: boolean
  busy: boolean
  onSubmit: (password: string) => void
}

export function PasswordForm({ wrong, busy, onSubmit }: PasswordFormProps) {
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (password && !busy) onSubmit(password)
  }
  return (
    <form className="password" onSubmit={submit}>
      <h1 className="password__title">Bu dosya parolalı</h1>
      <p className="password__text">Açmak için dosyanın parolasını yaz. Parola kaydedilmez.</p>
      <label className="password__label" htmlFor="password">
        Parola
      </label>
      <div className="password__field">
        <input
          id="password"
          type={visible ? 'text' : 'password'}
          value={password}
          autoFocus
          autoComplete="off"
          aria-invalid={wrong}
          aria-describedby={wrong ? 'password-error' : undefined}
          onChange={(e) => setPassword(e.target.value)}
        />
        <button type="button" className="password__toggle" onClick={() => setVisible(!visible)}>
          {visible ? 'Gizle' : 'Göster'}
        </button>
      </div>
      {wrong && (
        <p id="password-error" className="password__error" role="alert">
          Parola yanlış. Büyük ve küçük harflere dikkat ederek yeniden dene.
        </p>
      )}
      <button type="submit" className="password__open" disabled={!password || busy}>
        {busy ? 'Açılıyor…' : 'Aç'}
      </button>
    </form>
  )
}

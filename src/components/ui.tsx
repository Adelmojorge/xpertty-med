import { createContext, useCallback, useContext, useEffect, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import clsx from 'clsx'
import { AlertTriangle, CheckCircle2, Loader2, X, Inbox, Lock } from 'lucide-react'

export const cx = clsx

type BtnVariant = 'primary' | 'navy' | 'outline' | 'ghost' | 'danger'
export function Button({ variant = 'primary', size = 'md', loading, className, children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: 'sm' | 'md'; loading?: boolean }) {
  return (
    <button {...p} disabled={p.disabled || loading}
      className={cx('inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-navy/40 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap',
        size === 'sm' ? 'h-8 px-3 text-xs' : 'h-10 px-4 text-sm',
        variant === 'primary' && 'bg-go-700 text-white hover:bg-go-600 shadow-sm',
        variant === 'navy' && 'bg-navy text-white hover:bg-navy-800 shadow-sm',
        variant === 'outline' && 'border border-ink-200 bg-white text-ink-700 hover:bg-ink-50',
        variant === 'ghost' && 'text-ink-700 hover:bg-ink-100',
        variant === 'danger' && 'bg-rose-600 text-white hover:bg-rose-700',
        className)}>
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}{children}
    </button>
  )
}

export const Card = ({ className, children }: { className?: string; children: ReactNode }) =>
  <div className={cx('rounded-xl border border-ink-200 bg-white shadow-card', className)}>{children}</div>

export const CardHeader = ({ title, subtitle, action }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode }) => (
  <div className="flex items-start justify-between gap-3 border-b border-ink-100 px-5 py-4">
    <div><h3 className="text-sm font-bold text-ink-900">{title}</h3>{subtitle && <p className="mt-0.5 text-xs text-ink-500">{subtitle}</p>}</div>
    {action}
  </div>
)

export function Field({ label, hint, error, children, className }: { label: string; hint?: string; error?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cx('block', className)}>
      <span className="mb-1.5 block text-xs font-semibold text-ink-700">{label}</span>
      {children}
      {hint && !error && <span className="mt-1 block text-xs text-ink-500">{hint}</span>}
      {error && <span className="mt-1 block text-xs text-rose-600">{error}</span>}
    </label>
  )
}
const inputCls = 'w-full rounded-lg border border-ink-200 bg-white px-3 text-sm text-ink-900 placeholder:text-ink-300 focus:border-navy focus:outline-none focus:ring-2 focus:ring-navy/15 disabled:bg-ink-50'
export const Input = (p: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={cx(inputCls, 'h-10', p.className)} />
export const Textarea = (p: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea rows={3} {...p} className={cx(inputCls, 'py-2', p.className)} />
export const Select = ({ children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={cx(inputCls, 'h-10 pr-8', p.className)}>{children}</select>

export const Badge = ({ className, children }: { className?: string; children: ReactNode }) =>
  <span className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold', className ?? 'bg-ink-100 text-ink-700')}>{children}</span>

export const Spinner = ({ label = 'A carregar…' }: { label?: string }) =>
  <div className="flex items-center justify-center gap-2 py-16 text-sm text-ink-500"><Loader2 className="h-5 w-5 animate-spin text-navy" />{label}</div>

export const ErrorBox = ({ message, onRetry }: { message: string; onRetry?: () => void }) => (
  <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
    <div className="flex-1">{message}</div>
    {onRetry && <button onClick={onRetry} className="font-semibold underline">Tentar novamente</button>}
  </div>
)

export const Empty = ({ title, text, action }: { title: string; text?: string; action?: ReactNode }) => (
  <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
    <div className="mb-3 rounded-full bg-navy-50 p-3"><Inbox className="h-6 w-6 text-navy" /></div>
    <p className="text-sm font-bold text-ink-900">{title}</p>
    {text && <p className="mt-1 max-w-sm text-sm text-ink-500">{text}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
)

export const NoAccess = ({ what }: { what: string }) => (
  <Card className="mx-auto mt-10 max-w-lg"><div className="flex flex-col items-center px-6 py-12 text-center">
    <div className="mb-3 rounded-full bg-ink-100 p-3"><Lock className="h-6 w-6 text-ink-500" /></div>
    <p className="font-bold text-ink-900">Sem acesso a {what}</p>
    <p className="mt-1 text-sm text-ink-500">O seu perfil não tem permissão para esta área. Fale com o proprietário ou administrador da clínica.</p>
  </div></Card>
)

export const PageHeader = ({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) => (
  <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
    <div><h1 className="text-xl font-extrabold tracking-tight text-ink-900 sm:text-2xl">{title}</h1>{subtitle && <p className="mt-1 text-sm text-ink-500">{subtitle}</p>}</div>
    {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
  </div>
)

export function Stat({ label, value, sub, icon, tone = 'navy', className }: { label: string; value: ReactNode; sub?: ReactNode; icon?: ReactNode; tone?: 'navy' | 'go' | 'amber' | 'rose' | 'ink'; className?: string }) {
  const tones = { navy: 'bg-navy-50 text-navy', go: 'bg-go-100 text-go-700', amber: 'bg-amber-50 text-amber-700', rose: 'bg-rose-50 text-rose-700', ink: 'bg-ink-100 text-ink-700' }
  return (
    <Card className={cx('p-4', className)}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-semibold text-ink-500">{label}</p>
        {icon && <span className={cx('rounded-lg p-1.5', tones[tone])}>{icon}</span>}
      </div>
      <p className="mt-2 text-xl font-extrabold tracking-tight text-ink-900 tabular-nums">{value}</p>
      {sub && <p className="mt-1 text-xs text-ink-500">{sub}</p>}
    </Card>
  )
}

export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose(): void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink-900/40 p-0 sm:items-center sm:p-4" onMouseDown={onClose}>
      <div onMouseDown={(e) => e.stopPropagation()} className={cx('flex max-h-[92vh] w-full flex-col rounded-t-2xl bg-white shadow-xl sm:rounded-2xl', wide ? 'sm:max-w-3xl' : 'sm:max-w-lg')}>
        <div className="flex items-center justify-between border-b border-ink-100 px-5 py-4">
          <h2 className="text-base font-bold text-ink-900">{title}</h2>
          <button onClick={onClose} className="rounded-lg p-1 text-ink-500 hover:bg-ink-100" aria-label="Fechar"><X className="h-5 w-5" /></button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-ink-100 px-5 py-3">{footer}</div>}
      </div>
    </div>
  )
}

// ---------- Toasts ----------
type Toast = { id: number; kind: 'ok' | 'err'; text: string }
const ToastCtx = createContext<(kind: Toast['kind'], text: string) => void>(() => {})
export function ToastProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<Toast[]>([])
  const push = useCallback((kind: Toast['kind'], text: string) => {
    const id = Date.now() + Math.random()
    setList((l) => [...l, { id, kind, text }])
    setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), 4500)
  }, [])
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="fixed bottom-4 right-4 z-[60] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2">
        {list.map((t) => (
          <div key={t.id} className={cx('flex items-start gap-2 rounded-xl px-4 py-3 text-sm shadow-lg', t.kind === 'ok' ? 'bg-navy-950 text-white' : 'bg-rose-600 text-white')}>
            {t.kind === 'ok' ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-go" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />}{t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  )
}
export const useToast = () => useContext(ToastCtx)

export function Logo({ light, compact }: { light?: boolean; compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <img src={`${import.meta.env.BASE_URL}${light ? 'symbol-white.png' : 'symbol.png'}`} alt="" className="h-8 w-auto shrink-0" />
      {!compact && <div className="leading-none">
        <span className={cx('text-lg font-extrabold tracking-tight', light ? 'text-white' : 'text-navy')}>Xpertty</span>
        <span className={cx('ml-1 text-lg font-semibold', light ? 'text-go' : 'text-go-700')}>Med</span>
      </div>}
    </div>
  )
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange(v: NoInfer<T>): void; items: { id: NoInfer<T>; label: string }[] }) {
  return (
    <div className="inline-flex rounded-lg bg-ink-100 p-1">
      {items.map((i) => (
        <button key={i.id} onClick={() => onChange(i.id)} className={cx('rounded-md px-3 py-1.5 text-xs font-semibold transition', value === i.id ? 'bg-white text-navy shadow-sm' : 'text-ink-500 hover:text-ink-900')}>{i.label}</button>
      ))}
    </div>
  )
}

/** Botão com confirmação em dois cliques (sem diálogos do navegador). */
export function ConfirmButton({ onConfirm, children, confirmLabel = 'Clique de novo para confirmar', ...p }: Omit<Parameters<typeof Button>[0], 'onClick'> & { onConfirm(): void; confirmLabel?: string }) {
  const [armed, setArmed] = useState(false)
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 4000); return () => clearTimeout(t) }, [armed])
  return <Button {...p} onClick={() => (armed ? (setArmed(false), onConfirm()) : setArmed(true))}>{armed ? confirmLabel : children}</Button>
}

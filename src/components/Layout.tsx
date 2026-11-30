import { useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { LayoutDashboard, Kanban, Users, CalendarDays, Wallet, FileText, UserCog, Workflow, Sparkles, Settings, LogOut, KeyRound, Crown, Eye, Menu, X, FlaskConical, ChevronsUpDown } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { db, isDemo, hasBackend, exitDemo, setRecovering } from '../data/source'
import { ROLE_LABEL, type Perm } from '../lib/permissions'
import { Logo, cx } from './ui'

const NAV: { to: string; label: string; icon: any; perm?: Perm }[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/crm', label: 'CRM', icon: Kanban, perm: 'crm.view' },
  { to: '/pacientes', label: 'Pacientes', icon: Users, perm: 'patients.view' },
  { to: '/agenda', label: 'Agenda', icon: CalendarDays, perm: 'agenda.view' },
  { to: '/orcamentos', label: 'Orçamentos', icon: FileText, perm: 'quotes.view' },
  { to: '/financeiro', label: 'Financeiro', icon: Wallet, perm: 'finance.view' },
  { to: '/equipa', label: 'Equipa', icon: UserCog, perm: 'team.view' },
  { to: '/automacoes', label: 'Automações', icon: Workflow, perm: 'automation.manage' },
  { to: '/ai', label: 'Xpertty AI', icon: Sparkles, perm: 'ai.use' },
  { to: '/configuracoes', label: 'Configurações', icon: Settings, perm: 'settings.manage' },
]

export default function Layout() {
  const { user, clinic, clinics, member, setClinicId, can, refresh, isPlatformAdmin, viewingAsAdmin, memberships } = useAuth()
  const [open, setOpen] = useState(false)
  const nav = useNavigate()
  const loc = useLocation()
  const items = NAV.filter((n) => !n.perm || can(n.perm))

  const sidebar = (
    <div className="flex h-full flex-col bg-navy-950 text-white">
      <div className="flex items-center justify-between px-5 py-5"><Logo light /><button className="lg:hidden" onClick={() => setOpen(false)} aria-label="Fechar menu"><X className="h-5 w-5" /></button></div>
      {clinics.length > 1 ? (
        <label className="mx-3 mb-3 flex items-center gap-2 rounded-lg bg-white/5 px-3 py-2 text-xs">
          <ChevronsUpDown className="h-4 w-4 text-white/50" />
          <select value={clinic?.id} onChange={(e) => { setClinicId(e.target.value); nav('/') }} className="w-full bg-transparent font-semibold outline-none [&>option]:text-ink-900">
            {clinics.map((c) => <option key={c.id} value={c.id}>{c.name}{isPlatformAdmin && !memberships.some((m) => m.clinic_id === c.id) ? ' (cliente)' : ''}{c.status === 'suspensa' ? ' · suspensa' : ''}</option>)}
          </select>
        </label>
      ) : <div className="mx-3 mb-3 rounded-lg bg-white/5 px-3 py-2 text-xs font-semibold text-white/80 truncate">{clinic?.name}</div>}
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3">
        {isPlatformAdmin && (
          <NavLink to="/admin" onClick={() => setOpen(false)}
            className={({ isActive }) => cx('mb-2 flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-bold transition', isActive ? 'bg-go text-navy-950' : 'bg-go/15 text-go hover:bg-go/25')}>
            <Crown className="h-[18px] w-[18px]" />Modo Deus
          </NavLink>
        )}
        {items.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} end={to === '/'} onClick={() => setOpen(false)}
            className={({ isActive }) => cx('flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition',
              isActive ? 'bg-white text-navy shadow-sm' : 'text-white/70 hover:bg-white/10 hover:text-white')}>
            <Icon className="h-[18px] w-[18px]" />{label}
            {to === '/ai' && <span className="ml-auto rounded bg-go px-1.5 py-0.5 text-[9px] font-bold text-navy-950">IA</span>}
          </NavLink>
        ))}
      </nav>
      <div className="border-t border-white/10 p-3">
        <div className="flex items-center gap-3 rounded-lg px-2 py-2">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-go font-bold text-navy-950">{(member?.full_name ?? user?.email ?? '?')[0]}</div>
          <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{member?.full_name ?? user?.email}</p><p className="truncate text-xs text-white/50">{member ? ROLE_LABEL[member.role] : ''}</p></div>
          <button onClick={() => { setRecovering(true); refresh() }} title="Alterar palavra-passe" className="rounded-lg p-2 text-white/60 hover:bg-white/10 hover:text-white"><KeyRound className="h-4 w-4" /></button>
          <button onClick={() => db.signOut()} title="Terminar sessão" className="rounded-lg p-2 text-white/60 hover:bg-white/10 hover:text-white"><LogOut className="h-4 w-4" /></button>
        </div>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 lg:block">{sidebar}</aside>
      {open && <div className="fixed inset-0 z-50 lg:hidden"><div className="absolute inset-0 bg-ink-900/50" onClick={() => setOpen(false)} /><aside className="absolute inset-y-0 left-0 w-72">{sidebar}</aside></div>}
      <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-ink-200 bg-white/90 px-4 py-3 backdrop-blur lg:hidden">
        <button onClick={() => setOpen(true)} aria-label="Abrir menu" className="rounded-lg p-1.5 hover:bg-ink-100"><Menu className="h-5 w-5" /></button>
        <Logo />
      </header>
      {viewingAsAdmin && loc.pathname !== '/admin' && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-go/30 bg-navy-950 px-4 py-2 text-xs text-white sm:px-8">
          <Eye className="h-4 w-4 text-go" /><b>Modo Deus:</b><span>está a ver <b>{clinic?.name}</b> como proprietário{clinic?.status === 'suspensa' ? ' (clínica suspensa)' : ''}. Registos clínicos ficam ocultos.</span>
          <button onClick={() => nav('/admin')} className="ml-auto rounded-md bg-go px-2.5 py-1 font-bold text-navy-950 hover:bg-white">Voltar ao Modo Deus</button>
        </div>
      )}
      {(isDemo || clinic?.has_demo_data) && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900 sm:px-8">
          <FlaskConical className="h-4 w-4" />
          <b>Dados de demonstração.</b>
          <span>{isDemo ? 'Ambiente de demonstração: dados fictícios guardados só neste navegador.' : 'Esta clínica contém registos fictícios. Pode removê-los em Configurações.'}</span>
          {isDemo && hasBackend && <button onClick={exitDemo} className="ml-auto rounded-md bg-amber-900 px-2.5 py-1 font-semibold text-white hover:bg-amber-800">Sair da demonstração e criar conta</button>}
        </div>
      )}
      <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-8 sm:py-8"><Outlet /></main>
    </div>
  )
}

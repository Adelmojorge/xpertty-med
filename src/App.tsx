import { lazy, Suspense } from 'react'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './hooks/useAuth'
import { Spinner, ToastProvider } from './components/ui'
import Layout from './components/Layout'
import Login from './pages/Login'
import Landing from './pages/Landing'
import NewPassword from './pages/NewPassword'
import { isRecovering } from './data/source'
import Onboarding from './pages/Onboarding'

const Dashboard = lazy(() => import('./pages/Dashboard'))
const CRM = lazy(() => import('./pages/CRM'))
const Patients = lazy(() => import('./pages/Patients'))
const Agenda = lazy(() => import('./pages/Agenda'))
const Finance = lazy(() => import('./pages/Finance'))
const Quotes = lazy(() => import('./pages/Quotes'))
const Team = lazy(() => import('./pages/Team'))
const Automations = lazy(() => import('./pages/Automations'))
const AI = lazy(() => import('./pages/AI'))
const Settings = lazy(() => import('./pages/Settings'))
const Admin = lazy(() => import('./pages/Admin'))
import Suspended from './pages/Suspended'

function Gate() {
  const { loading, user, clinic, isPlatformAdmin } = useAuth()
  if (loading) return <div className="min-h-screen"><Spinner label="A iniciar Xpertty Med…" /></div>
  if (!user) return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/entrar" element={<Login key="in" />} />
      <Route path="/criar-conta" element={<Login key="up" initial="up" />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
  if (isRecovering()) return <NewPassword />
  if (clinic?.status === 'suspensa' && !isPlatformAdmin) return <Suspended />
  if (!clinic) return <Routes><Route path="*" element={<Onboarding />} /></Routes>
  return (
    <Suspense fallback={<Spinner />}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Dashboard />} />
          <Route path="crm" element={<CRM />} />
          <Route path="pacientes" element={<Patients />} />
          <Route path="agenda" element={<Agenda />} />
          <Route path="financeiro" element={<Finance />} />
          <Route path="orcamentos" element={<Quotes />} />
          <Route path="equipa" element={<Team />} />
          <Route path="automacoes" element={<Automations />} />
          <Route path="ai" element={<AI />} />
          <Route path="configuracoes" element={<Settings />} />
          <Route path="admin" element={<Admin />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </Suspense>
  )
}

export default function App() {
  return <HashRouter><ToastProvider><AuthProvider><Gate /></AuthProvider></ToastProvider></HashRouter>
}

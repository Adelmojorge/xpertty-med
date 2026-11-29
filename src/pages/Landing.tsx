import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight, BarChart3, BellRing, CalendarCheck2, Check, ChevronDown, FileText, Kanban, LayoutDashboard, Lock,
  MessageCircle, Play, ShieldCheck, Sparkles, Stethoscope, Smile, Activity, HeartPulse, Users, Wallet, X,
} from 'lucide-react'
import { enterDemo } from '../data/source'
import { Logo, cx } from '../components/ui'

const img = (f: string) => `${import.meta.env.BASE_URL}landing/${f}.webp`

const MODULES = ['Dashboard', 'CRM comercial', 'Agenda da equipa', 'Pacientes', 'Orçamentos', 'Financeiro em Kz', 'Automações WhatsApp', 'Xpertty AI', 'Multi-clínica', 'Permissões por função']

const TOUR = [
  { id: 'gestao', tab: 'Gestão', icon: LayoutDashboard, kicker: 'DASHBOARD', title: 'A clínica inteira no primeiro ecrã', text: 'Receita do dia, da semana e do mês, meta mensal, consultas, faltas, conversão comercial e serviços que mais faturam.', shot: 'dashboard' },
  { id: 'crm', tab: 'CRM', icon: Kanban, kicker: 'CRM COMERCIAL', title: 'Cada lead no lugar certo', text: 'Funil arrastável do primeiro contacto à venda, com valor por etapa, responsável, temperatura e próxima ação.', shot: 'crm' },
  { id: 'agenda', tab: 'Agenda', icon: CalendarCheck2, kicker: 'SECRETARIA', title: 'Agenda de toda a equipa', text: 'Uma coluna por profissional, confirmações à vista e conflitos de horário bloqueados automaticamente.', shot: 'agenda' },
  { id: 'fin', tab: 'Financeiro', icon: Wallet, kicker: 'FINANCEIRO', title: 'O caixa sem folhas de Excel', text: 'Receitas, despesas, pagamentos parciais, Multicaixa Express e TPA, contas a receber e resultado operacional.', shot: 'financeiro' },
  { id: 'pac', tab: 'Pacientes', icon: Users, kicker: 'PACIENTES', title: 'Uma base de pacientes viva', text: 'Ativos, sem retorno marcado e aniversariantes, com o histórico administrativo separado dos dados clínicos.', shot: 'pacientes' },
  { id: 'ai', tab: 'Xpertty AI', icon: Sparkles, kicker: 'INTELIGÊNCIA ARTIFICIAL', title: 'Pergunte e a Xpertty AI responde', text: 'Quanto faturámos? Que orçamentos estão parados? A IA responde com os números da clínica, dentro das permissões de cada perfil.', shot: 'ai' },
]

const CARDS = [
  ['GESTÃO', 'Abra o sistema e saiba exatamente como a clínica está.'],
  ['CRM', 'Cada contacto vira lead, com responsável e prazo.'],
  ['ORÇAMENTOS', 'Orçamento parado há mais de 3 dias é sinalizado para follow-up.'],
  ['XPERTTY AI', 'Pergunte quanto faturou e receba a resposta em segundos.'],
  ['AGENDA', 'Confirmações e faltas à vista para reduzir cadeiras vazias.'],
  ['FINANCEIRO', 'O que entra, o que sai e a meta do mês, em Kwanza.'],
]

const FRONTS = [
  { n: '01', title: 'Vender mais', icon: BarChart3, text: 'Mais conversas transformadas em pacientes.', items: ['Funil comercial com valor por etapa', 'Orçamentos com descontos controlados', 'Follow-ups com prazo e responsável', 'Conversão por origem: WhatsApp, Instagram, indicação'] },
  { n: '02', title: 'Atender melhor', icon: HeartPulse, text: 'Uma recepção organizada e sem conflitos.', items: ['Agenda por profissional, dia e semana', 'Confirmações, chegadas, faltas e cancelamentos', 'Ficha administrativa e área clínica protegida', 'Lembretes via WhatsApp Business (API oficial)'] },
  { n: '03', title: 'Gerir melhor', icon: Activity, text: 'Decisões com números, não com palpites.', items: ['Receitas, despesas e resultado operacional', 'Pagamentos parciais e contas a receber', 'Relatório mensal e exportação', 'Equipa com permissões por função'] },
]

const SPECIALTIES = [
  { icon: Smile, title: 'Clínicas dentárias', text: 'Orçamentos de implantes e ortodontia com follow-up, pagamentos parciais e agenda por cadeira.' },
  { icon: Sparkles, title: 'Estética e harmonização', text: 'Leads do Instagram e WhatsApp no CRM, retornos e protocolos acompanhados.' },
  { icon: Stethoscope, title: 'Clínicas médicas', text: 'Agenda por especialidade, ficha clínica protegida e controlo de faltas.' },
  { icon: Activity, title: 'Fisioterapia', text: 'Sessões recorrentes, pacientes sem retorno e reativação automática.' },
]

const FAQ = [
  ['Preciso de instalar alguma coisa?', 'Não. A Xpertty Med funciona no navegador, no computador, tablet ou telemóvel. Basta criar conta e registar a clínica.'],
  ['Os dados da minha clínica ficam protegidos?', 'Sim. Cada clínica tem os dados isolados na base de dados (Row Level Security). Nenhuma clínica vê dados de outra, e a área clínica só é visível a quem tem acesso clínico.'],
  ['Funciona com Kwanza e métodos de pagamento angolanos?', 'Sim. Todos os valores são em Kwanza e os pagamentos aceitam numerário, Multicaixa Express, TPA e transferência, incluindo pagamentos parciais.'],
  ['A integração com WhatsApp já envia mensagens?', 'A arquitetura usa a API oficial da Meta (WhatsApp Business Platform). Os envios são ativados quando a clínica liga uma conta WhatsApp Business verificada, com templates aprovados.'],
  ['A Xpertty AI faz diagnósticos?', 'Não. A Xpertty AI responde apenas a perguntas de gestão (faturação, leads, agenda, orçamentos) e recusa qualquer pedido de diagnóstico ou prescrição.'],
  ['Emite faturas?', 'A Xpertty Med regista receitas e imprime orçamentos. A emissão de faturas legais em Angola exige software certificado pela AGT; pode usar o seu sistema de faturação em paralelo.'],
]

function Browser({ src, alt, className }: { src: string; alt: string; className?: string }) {
  return (
    <div className={cx('overflow-hidden rounded-2xl border border-ink-200 bg-white shadow-[0_30px_80px_-20px_rgba(0,16,77,.35)]', className)}>
      <div className="flex items-center gap-1.5 border-b border-ink-100 bg-ink-50 px-3 py-2">
        <span className="h-2.5 w-2.5 rounded-full bg-rose-300" /><span className="h-2.5 w-2.5 rounded-full bg-amber-300" /><span className="h-2.5 w-2.5 rounded-full bg-go/60" />
        <span className="ml-3 truncate rounded-md bg-white px-2 py-0.5 text-[10px] text-ink-500">xpertty.codedropstudio.online</span>
      </div>
      <img src={src} alt={alt} className="block w-full" loading="lazy" />
    </div>
  )
}

export default function Landing() {
  const [tour, setTour] = useState(0)
  const [paused, setPaused] = useState(false)
  const [open, setOpen] = useState<number | null>(0)
  const [menu, setMenu] = useState(false)
  useEffect(() => {
    if (paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = setInterval(() => setTour((i) => (i + 1) % TOUR.length), 6000)
    return () => clearInterval(t)
  }, [paused])
  const cur = TOUR[tour]

  return (
    <div className="bg-white text-ink-900">
      {/* Faixa de módulos */}
      <div className="overflow-hidden bg-navy-950 py-2 text-[11px] font-semibold tracking-widest text-white/80">
        <div className="flex w-max animate-marquee gap-10 whitespace-nowrap">
          {[...MODULES, ...MODULES].map((m, i) => <span key={i} className="flex items-center gap-10">{m.toUpperCase()}<span className="h-1 w-1 rounded-full bg-go" /></span>)}
        </div>
      </div>

      {/* Navegação */}
      <header className="sticky top-0 z-40 px-3 pt-3 sm:px-6">
        <nav className="mx-auto flex max-w-6xl items-center justify-between rounded-2xl border border-ink-200/80 bg-white/85 px-4 py-2.5 shadow-sm backdrop-blur">
          <Link to="/"><Logo /></Link>
          <div className="hidden items-center gap-7 text-sm font-semibold text-ink-700 md:flex">
            <a href="#funcionalidades" onClick={(e) => { e.preventDefault(); document.getElementById('funcionalidades')?.scrollIntoView({ behavior: 'smooth' }) }} className="hover:text-navy">Funcionalidades</a>
            <a href="#especialidades" onClick={(e) => { e.preventDefault(); document.getElementById('especialidades')?.scrollIntoView({ behavior: 'smooth' }) }} className="hover:text-navy">Especialidades</a>
            <a href="#perguntas" onClick={(e) => { e.preventDefault(); document.getElementById('perguntas')?.scrollIntoView({ behavior: 'smooth' }) }} className="hover:text-navy">Perguntas</a>
          </div>
          <div className="flex items-center gap-2">
            <Link to="/entrar" className="hidden rounded-xl border border-ink-200 px-4 py-2 text-sm font-semibold hover:border-navy hover:text-navy sm:inline-block">Entrar</Link>
            <Link to="/criar-conta" className="rounded-xl bg-navy px-4 py-2 text-sm font-semibold text-white hover:bg-navy-800">Criar conta</Link>
            <button onClick={() => setMenu(!menu)} className="rounded-lg p-2 md:hidden" aria-label="Menu">{menu ? <X className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}</button>
          </div>
        </nav>
        {menu && <div className="mx-auto mt-2 flex max-w-6xl flex-col gap-1 rounded-2xl border border-ink-200 bg-white p-3 text-sm font-semibold shadow md:hidden">
          <Link to="/entrar" className="rounded-lg px-3 py-2 hover:bg-ink-50">Entrar</Link>
          <button onClick={enterDemo} className="rounded-lg px-3 py-2 text-left hover:bg-ink-50">Ver demonstração</button>
        </div>}
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden px-4 pb-16 pt-14 sm:px-6 sm:pt-20">
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,#E6ECFB_1px,transparent_1px),linear-gradient(to_bottom,#E6ECFB_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_70%)]" />
        <div className="pointer-events-none absolute -right-40 top-20 h-96 w-96 rounded-full bg-go/15 blur-3xl" />
        <div className="pointer-events-none absolute -left-40 top-40 h-96 w-96 rounded-full bg-navy/15 blur-3xl" />
        <div className="relative mx-auto max-w-4xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-ink-200 bg-white px-3 py-1.5 text-xs font-semibold text-ink-700 shadow-sm">
            <img src={`${import.meta.env.BASE_URL}symbol.png`} alt="" className="h-4" />Xpertty Med · o sistema de gestão da sua clínica
          </span>
          <h1 className="mt-6 text-4xl font-extrabold leading-[1.05] tracking-tight text-navy-950 sm:text-6xl">
            A sua clínica inteira,<br /><span className="text-navy">organizada num só sistema.</span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base text-ink-500 sm:text-lg">
            Comercial, agenda, pacientes, orçamentos, financeiro em Kwanza e inteligência artificial. Tudo ligado para vender mais, atender melhor e ter o controlo da clínica.
          </p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link to="/criar-conta" className="inline-flex items-center justify-center gap-2 rounded-xl bg-go-700 px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-go/20 hover:bg-go-600">Começar agora <ArrowRight className="h-4 w-4" /></Link>
            <button onClick={enterDemo} className="inline-flex items-center justify-center gap-2 rounded-xl border border-ink-200 bg-white px-6 py-3.5 text-sm font-bold text-navy-950 hover:border-navy"><Play className="h-4 w-4 text-navy" />Ver demonstração</button>
          </div>
          <p className="mt-3 text-xs text-ink-500">A demonstração abre com dados fictícios, sem criar conta.</p>
        </div>
        <div className="relative mx-auto mt-14 max-w-5xl">
          <Browser src={img('dashboard')} alt="Dashboard da Xpertty Med" />
          <div className="absolute -left-4 top-16 hidden w-60 rounded-xl border border-ink-200 bg-white p-3 shadow-xl lg:block">
            <p className="flex items-center gap-2 text-xs font-bold"><span className="rounded-md bg-go-100 p-1 text-go-700"><Check className="h-3 w-3" /></span>Orçamento aprovado</p>
            <p className="mt-1 text-xs text-ink-500">Implante dentário · 650 000 Kz</p>
          </div>
          <div className="absolute -right-4 bottom-20 hidden w-60 rounded-xl border border-ink-200 bg-white p-3 shadow-xl lg:block">
            <p className="flex items-center gap-2 text-xs font-bold"><span className="rounded-md bg-navy-50 p-1 text-navy"><MessageCircle className="h-3 w-3" /></span>Novo lead do Instagram</p>
            <p className="mt-1 text-xs text-ink-500">Quer marcar uma avaliação</p>
          </div>
          <p className="mt-3 text-center text-[11px] text-ink-300">Imagens do sistema com dados de demonstração.</p>
        </div>
      </section>

      {/* Tour do produto */}
      <section id="funcionalidades" className="scroll-mt-24 bg-ink-50 px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <p className="text-center text-xs font-bold tracking-[0.2em] text-go-700">CONHEÇA O SISTEMA</p>
          <h2 className="mt-2 text-center text-3xl font-extrabold tracking-tight text-navy-950 sm:text-4xl">Tudo o que a clínica precisa, ligado.</h2>
          <div className="mt-8 flex flex-wrap justify-center gap-2" onMouseEnter={() => setPaused(true)}>
            {TOUR.map((t, i) => (
              <button key={t.id} onClick={() => { setTour(i); setPaused(true) }}
                className={cx('inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition', i === tour ? 'border-navy bg-navy text-white' : 'border-ink-200 bg-white text-ink-700 hover:border-navy/40')}>
                <t.icon className="h-4 w-4" />{t.tab}
              </button>
            ))}
          </div>
          <div className="mt-10 grid items-center gap-10 lg:grid-cols-[1fr_1.6fr]">
            <div>
              <p className="font-mono text-xs text-ink-500">{String(tour + 1).padStart(2, '0')} / {String(TOUR.length).padStart(2, '0')}</p>
              <div className="mt-2 flex gap-1.5">{TOUR.map((_, i) => <span key={i} className={cx('h-1 w-8 rounded-full', i <= tour ? 'bg-navy' : 'bg-ink-200')} />)}</div>
              <p className="mt-6 text-xs font-bold tracking-[0.2em] text-go-700">{cur.kicker}</p>
              <h3 className="mt-2 text-3xl font-extrabold leading-tight text-navy-950">{cur.title}</h3>
              <p className="mt-3 text-ink-500">{cur.text}</p>
              <Link to="/criar-conta" className="mt-6 inline-flex items-center gap-2 text-sm font-bold text-navy hover:underline">Experimentar na minha clínica <ArrowRight className="h-4 w-4" /></Link>
            </div>
            <Browser key={cur.id} src={img(cur.shot)} alt={cur.title} className="animate-fadein" />
          </div>
        </div>
      </section>

      {/* Cartões em carrossel */}
      <section className="overflow-hidden py-14">
        <div className="flex w-max animate-marquee-slow gap-4">
          {[...CARDS, ...CARDS].map(([k, t], i) => (
            <div key={i} className="w-80 shrink-0 rounded-2xl border border-ink-200 bg-white p-5">
              <p className="font-mono text-[11px] font-semibold tracking-widest text-go-700">{k}</p>
              <p className="mt-2 font-semibold text-navy-950">{t}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Antes / depois */}
      <section className="px-4 py-16 sm:px-6">
        <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-2">
          <div className="rounded-3xl border border-ink-200 bg-ink-50 p-8">
            <p className="text-xs font-bold tracking-[0.2em] text-rose-600">HOJE</p>
            <h3 className="mt-2 text-2xl font-extrabold text-navy-950">A mesma informação espalhada por sete sítios.</h3>
            <p className="mt-2 text-sm text-ink-500">WhatsApp, caderno, Excel, papelinhos, email. A informação existe, mas ninguém a encontra quando precisa.</p>
            <div className="mt-6 flex flex-wrap gap-2">
              {['Ainda há vaga na sexta?', 'ligar à paciente do orçamento!!', '450 mil pago? confirmar', 'Re: Re: orçamento implante', 'Confirma a minha consulta?', 'luvas a acabar', 'Quanto faturámos este mês?'].map((t, i) => (
                <span key={t} className="rounded-lg border border-ink-200 bg-white px-3 py-1.5 text-xs text-ink-700 shadow-sm" style={{ transform: `rotate(${(i % 2 ? 1 : -1) * (1 + (i % 3))}deg)` }}>{t}</span>
              ))}
            </div>
          </div>
          <div className="rounded-3xl bg-navy-950 p-8 text-white">
            <p className="text-xs font-bold tracking-[0.2em] text-go">COM A XPERTTY MED</p>
            <h3 className="mt-2 text-2xl font-extrabold">Tudo no lugar certo.</h3>
            <p className="mt-2 text-sm text-white/70">Cada contacto vira lead, cada lead vira consulta, cada venda entra no caixa. Você só acompanha.</p>
            <ul className="mt-6 space-y-2.5 text-sm">
              {[[MessageCircle, 'Novo lead registado no CRM com responsável'], [CalendarCheck2, 'Consulta de sexta marcada sem conflitos'], [FileText, 'Orçamento parado sinalizado para follow-up'], [Wallet, 'Pagamento parcial de 450 000 Kz registado'], [Sparkles, '“Quanto faturámos?” respondido pela Xpertty AI']].map(([I, t]: any) => (
                <li key={t} className="flex items-center gap-3 rounded-xl bg-white/5 px-3 py-2.5"><I className="h-4 w-4 shrink-0 text-go" />{t}<Check className="ml-auto h-4 w-4 text-go" /></li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Três frentes */}
      <section className="bg-ink-50 px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <p className="text-center text-xs font-bold tracking-[0.2em] text-go-700">UM LOGIN SÓ</p>
          <h2 className="mt-2 text-center text-3xl font-extrabold tracking-tight text-navy-950 sm:text-4xl">Três frentes ligadas num único sistema.</h2>
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {FRONTS.map((f) => (
              <div key={f.n} className="rounded-3xl border border-ink-200 bg-white p-7">
                <div className="flex items-center justify-between"><span className="font-mono text-sm text-ink-300">{f.n}</span><span className="rounded-xl bg-navy-50 p-2.5 text-navy"><f.icon className="h-5 w-5" /></span></div>
                <h3 className="mt-4 text-xl font-extrabold text-navy-950">{f.title}</h3>
                <p className="mt-1 text-sm text-ink-500">{f.text}</p>
                <ul className="mt-5 space-y-2 text-sm">{f.items.map((it) => <li key={it} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-go-700" />{it}</li>)}</ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Xpertty AI */}
      <section className="px-4 py-20 sm:px-6">
        <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-2">
          <div>
            <p className="text-xs font-bold tracking-[0.2em] text-go-700">XPERTTY AI</p>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-navy-950 sm:text-4xl">Pergunte. A clínica responde.</h2>
            <p className="mt-4 text-ink-500">A Xpertty AI lê os dados reais da clínica e responde em segundos sobre faturação, leads, orçamentos, faltas e serviços. Cada pessoa só recebe respostas sobre aquilo que o seu perfil pode ver.</p>
            <ul className="mt-6 space-y-2 text-sm">
              {['Respostas com números da clínica, não estimativas', 'Respeita as permissões de cada função', 'Não faz diagnóstico nem prescrição'].map((t) => <li key={t} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 text-go-700" />{t}</li>)}
            </ul>
          </div>
          <div className="rounded-3xl bg-gradient-to-br from-navy to-navy-950 p-6 shadow-2xl sm:p-8">
            <div className="space-y-3 text-sm">
              <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-white/15 px-4 py-2.5 text-white">Temos orçamentos parados?</div>
              <div className="w-fit max-w-[90%] rounded-2xl rounded-bl-sm bg-white px-4 py-3 text-ink-900">Sim: <b>7 orçamentos</b> enviados há mais de 3 dias, somando <b>4,7 M Kz</b>. O maior é o #1022, de 1 340 000 Kz.</div>
              <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-white/15 px-4 py-2.5 text-white">E quanto faturámos este mês?</div>
              <div className="w-fit max-w-[90%] rounded-2xl rounded-bl-sm bg-white px-4 py-3 text-ink-900">Receita recebida em novembro: <b>22 280 000 Kz</b>, 89% da meta mensal.</div>
            </div>
            <div className="mt-5 flex items-center gap-2 rounded-xl bg-white/10 px-4 py-3 text-sm text-white/60"><Sparkles className="h-4 w-4 text-go" />Pergunte à Xpertty AI…</div>
            <p className="mt-3 text-[11px] text-white/40">Exemplo com dados de demonstração.</p>
          </div>
        </div>
      </section>

      {/* Especialidades */}
      <section id="especialidades" className="scroll-mt-24 bg-navy-950 px-4 py-20 text-white sm:px-6">
        <div className="mx-auto max-w-6xl">
          <p className="text-xs font-bold tracking-[0.2em] text-go">DENTÁRIA · ESTÉTICA · MEDICINA · FISIOTERAPIA</p>
          <h2 className="mt-2 max-w-2xl text-3xl font-extrabold tracking-tight sm:text-4xl">Feito para clínicas privadas em Angola.</h2>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {SPECIALTIES.map((s) => (
              <div key={s.title} className="rounded-2xl border border-white/10 bg-white/5 p-6">
                <s.icon className="h-6 w-6 text-go" /><h3 className="mt-4 font-bold">{s.title}</h3><p className="mt-2 text-sm text-white/65">{s.text}</p>
              </div>
            ))}
          </div>
          <div className="mt-10 grid gap-4 sm:grid-cols-3">
            {[[ShieldCheck, 'Dados isolados por clínica', 'Segurança aplicada na própria base de dados.'], [Lock, 'Área clínica protegida', 'Anamnese e evolução só para quem tem acesso clínico.'], [BellRing, 'Kwanza e Multicaixa', 'Valores em Kz, Multicaixa Express, TPA e transferência.']].map(([I, t, d]: any) => (
              <div key={t} className="flex gap-3"><I className="mt-0.5 h-5 w-5 shrink-0 text-go" /><div><p className="font-semibold">{t}</p><p className="text-sm text-white/60">{d}</p></div></div>
            ))}
          </div>
        </div>
      </section>

      {/* Como começar */}
      <section className="px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <p className="text-center text-xs font-bold tracking-[0.2em] text-go-700">COMO COMEÇAR</p>
          <h2 className="mt-2 text-center text-3xl font-extrabold tracking-tight text-navy-950 sm:text-4xl">Da conta criada à equipa a usar.</h2>
          <div className="mt-10 grid gap-4 md:grid-cols-4">
            {[['Crie a sua conta', 'Nome, email e palavra-passe. Confirme o email.'], ['Registe a clínica', 'Nome, especialidade e cidade. A clínica fica pronta em segundos.'], ['Convide a equipa', 'Recepção, profissionais e financeiro, cada um com a sua função.'], ['Comece a usar', 'Agenda, CRM, orçamentos e caixa no mesmo sistema.']].map(([t, d], i) => (
              <div key={t} className="relative rounded-2xl border border-ink-200 p-6">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-navy font-bold text-white">{i + 1}</span>
                <h3 className="mt-4 font-bold text-navy-950">{t}</h3><p className="mt-1 text-sm text-ink-500">{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Perguntas */}
      <section id="perguntas" className="scroll-mt-24 bg-ink-50 px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-3xl">
          <h2 className="text-center text-3xl font-extrabold tracking-tight text-navy-950">Perguntas frequentes</h2>
          <div className="mt-8 divide-y divide-ink-200 rounded-2xl border border-ink-200 bg-white">
            {FAQ.map(([q, a], i) => (
              <div key={q}>
                <button onClick={() => setOpen(open === i ? null : i)} className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left font-semibold text-navy-950" aria-expanded={open === i}>
                  {q}<ChevronDown className={cx('h-4 w-4 shrink-0 transition', open === i && 'rotate-180')} />
                </button>
                {open === i && <p className="px-5 pb-5 text-sm text-ink-500">{a}</p>}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA final */}
      <section className="px-4 py-20 sm:px-6">
        <div className="relative mx-auto max-w-6xl overflow-hidden rounded-3xl bg-navy px-6 py-14 text-center text-white sm:px-12">
          <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-go/30 blur-3xl" />
          <img src={`${import.meta.env.BASE_URL}symbol-white.png`} alt="" className="relative mx-auto h-12" />
          <h2 className="relative mt-5 text-3xl font-extrabold sm:text-4xl">Leve a Xpertty Med para a rotina da sua clínica.</h2>
          <p className="relative mx-auto mt-3 max-w-xl text-white/75">Crie a conta, registe a clínica e convide a equipa ainda hoje.</p>
          <div className="relative mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link to="/criar-conta" className="inline-flex items-center justify-center gap-2 rounded-xl bg-go px-6 py-3.5 text-sm font-bold text-navy-950 hover:bg-white">Criar conta <ArrowRight className="h-4 w-4" /></Link>
            <Link to="/entrar" className="inline-flex items-center justify-center rounded-xl border border-white/30 px-6 py-3.5 text-sm font-bold hover:bg-white/10">Já tenho conta — Entrar</Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-ink-200 px-4 py-10 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 sm:flex-row">
          <Logo />
          <p className="text-xs text-ink-500">© {new Date().getFullYear()} Xpertty Med · Gestão e crescimento para clínicas em Angola</p>
          <div className="flex gap-4 text-sm font-semibold"><Link to="/entrar" className="hover:text-navy">Entrar</Link><button onClick={enterDemo} className="hover:text-navy">Demonstração</button></div>
        </div>
      </footer>
    </div>
  )
}

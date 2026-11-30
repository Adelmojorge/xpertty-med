# Xpertty Med

Plataforma SaaS de gestão, CRM comercial e crescimento para clínicas privadas em Angola
(dentárias, estéticas, médicas e de fisioterapia). Multiempresa, em português, com valores em Kwanza (Kz).

**Stack:** React 18 · TypeScript · Tailwind CSS · Supabase (PostgreSQL, Auth, Row Level Security, Edge Functions, Storage)

---

## 1. Arrancar em 1 minuto (modo demonstração)

```bash
npm install
npm run dev        # http://localhost:5173
```

Sem variáveis de ambiente, a app arranca em **modo demonstração**: uma base de dados local (no navegador)
que reproduz as mesmas regras do Supabase (isolamento por clínica, permissões por função, conflitos de
agenda, pagamentos parciais, descontos autorizados). Os dados são fictícios e a interface mostra
sempre a faixa **"Dados de demonstração"**.

| Perfil | Email | Palavra-passe |
|---|---|---|
| Proprietário | proprietario@demo.xpertty.ao | demo1234 |
| Administrador | admin@demo.xpertty.ao | demo1234 |
| Recepcionista | rececao@demo.xpertty.ao | demo1234 |
| Profissional de saúde (com acesso clínico) | dentista@demo.xpertty.ao | demo1234 |
| Financeiro | financeiro@demo.xpertty.ao | demo1234 |
| Proprietário de **outra** clínica (teste de isolamento) | outra@demo.xpertty.ao | demo1234 |

## 2. Ligar ao Supabase (produção)

1. Crie um projeto em supabase.com (região mais próxima: `eu-west`).
2. Aplique as migrações, por ordem, no SQL Editor ou com a CLI:
   ```bash
   supabase link --project-ref SEU_REF
   supabase db push            # aplica supabase/migrations/0001..0004
   ```
3. Copie `.env.example` para `.env` e preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
4. Xpertty AI (opcional):
   ```bash
   supabase secrets set ANTHROPIC_API_KEY=...
   supabase functions deploy xpertty-ai
   ```
5. WhatsApp (quando a clínica tiver conta verificada na Meta):
   ```bash
   supabase secrets set WHATSAPP_VERIFY_TOKEN=... WHATSAPP_APP_SECRET=...
   supabase functions deploy whatsapp-webhook --no-verify-jwt
   ```
6. `npm run build` e publique a pasta `dist/` (Vercel, Netlify, Cloudflare Pages…).

Ao criar conta, o utilizador regista a clínica (RPC `create_clinic`), que cria o espaço isolado,
o proprietário, as categorias financeiras e as automações base. Em **Configurações → Dados de
demonstração** pode carregar registos fictícios (marcados `is_demo = true`) e removê-los depois.

## 3. Arquitetura

```
src/
  data/source.ts      Contrato único de dados (DataSource). A UI nunca chama o Supabase diretamente.
  data/supabase.ts    Implementação real (Supabase JS).
  data/demo.ts        Implementação de demonstração com as mesmas regras (RLS + triggers em JS).
  data/seed.ts        Gerador de dados fictícios (pacientes, leads, agenda, orçamentos, finanças).
  lib/permissions.ts  Matriz de permissões (espelho da RLS).
  lib/metrics.ts      Cálculo de KPIs partilhado (dashboard, financeiro, IA).
  lib/ai-local.ts     Motor de perguntas do modo demo (sem LLM).
  hooks/              Autenticação/clínica ativa, carregamento com estados de loading/erro.
  pages/              12 páginas (Login, Cadastro da clínica, Dashboard, CRM, Pacientes, Agenda,
                      Financeiro, Orçamentos, Equipa, Automações, Xpertty AI, Configurações).
supabase/
  migrations/0001_schema.sql     Tabelas, tipos, restrição de exclusão anti-conflito na agenda.
  migrations/0002_rls.sql        Row Level Security por clínica e por função.
  migrations/0003_functions.sql  Onboarding, convites, pagamentos parciais, descontos, aprovação de
                                 orçamentos, histórico do CRM, auditoria, KPIs, limpeza de demo.
  functions/xpertty-ai           IA com ferramentas de leitura que passam pela RLS do utilizador.
  functions/whatsapp-webhook     Webhook oficial da Cloud API (assinatura verificada) + envio por template.
```

### Regras garantidas na base de dados (testadas)

- **Isolamento multiempresa:** todas as tabelas têm `clinic_id` + RLS; uma clínica nunca lê dados de outra.
- **Conflitos de agenda:** `EXCLUDE USING gist (professional_id WITH =, tstzrange(...) WITH &&)` — impossível
  marcar duas consultas sobrepostas para o mesmo profissional (canceladas/faltas não contam).
- **Pagamentos parciais:** trigger recalcula `paid_amount` e o estado (pendente → parcial → pago) e bloqueia excessos.
- **Descontos autorizados:** acima de `max_discount_pct` só proprietário/administrador; fica registado quem autorizou.
- **Dados clínicos separados:** `patient_clinical_records` só é visível a membros com `clinical_access`; registos
  imutáveis (sem update/delete) e auditados. O proprietário não tem acesso clínico por defeito.
- **Aprovar orçamento** gera a conta a receber e move o lead para "Vendido".

### Permissões por função

| Área | Proprietário | Admin | Recepção | Profissional | Financeiro |
|---|---|---|---|---|---|
| Dashboard financeiro | ✓ | ✓ | – | – | ✓ |
| CRM | ✓ | ✓ | ✓ | – | – |
| Pacientes (editar) | ✓ | ✓ | ✓ | ver | ver |
| Agenda (gerir) | ✓ | ✓ | ✓ | ver + estado das suas | ver |
| Orçamentos | ✓ | ✓ | ✓ | ✓ | ver |
| Autorizar descontos | ✓ | ✓ | – | – | – |
| Financeiro | ✓ | ✓ | – | – | ✓ |
| Equipa / Automações / Configurações | ✓ | ✓ | – | – | – |
| Registos clínicos | apenas membros com "acesso clínico" |

### Xpertty AI

Em produção, a edge function cria o cliente Supabase **com o JWT do utilizador**, por isso a IA só vê o que a
RLS deixa esse perfil ver (um recepcionista que pergunte pela faturação recebe "sem permissão"). O modelo só
acede a dados por ferramentas fechadas (KPIs, orçamentos pendentes, receita por serviço, faltas, leads) — sem
SQL livre. O prompt de sistema proíbe diagnóstico, prescrição e interpretação clínica.

### Automações / WhatsApp

A arquitetura está pronta (tabelas `integrations`, `automations`, `message_outbox`, webhook com verificação de
assinatura, envio por template), mas **nada é enviado nem simulado** sem uma conta WhatsApp Business Platform
verificada, templates aprovados e o token configurado no servidor. A página Automações mostra apenas uma
pré-visualização do que seria gerado.

## Modo Deus (administração da plataforma)

Contas listadas na tabela `platform_admins` (inicialmente `adelmojorgee@gmail.com`, com email confirmado) veem o item
**Modo Deus** no menu:

- indicadores da plataforma (clínicas, utilizadores, consultas e receita dos últimos 30 dias, sem dados de demonstração);
- lista de todas as clínicas com proprietário, plano, estado, equipa, pacientes e atividade;
- **Ver**: abre qualquer clínica como proprietário (dashboard, CRM, agenda, financeiro, equipa, configurações);
- **Gerir**: mudar plano (teste/essencial/profissional/premium), suspender/reativar, notas internas, apagar (com confirmação pelo nome);
- lista de todos os utilizadores, com clínicas, funções, confirmação de email e último acesso.

Regras: tudo é verificado na base de dados (`is_platform_admin()`); uma clínica suspensa deixa de aceder ao sistema mas
mantém os dados; os **registos clínicos** (anamnese/evolução) nunca são visíveis ao administrador da plataforma.
Para acrescentar outro administrador: `insert into platform_admins(email) values ('email@exemplo.com');`

Na demonstração, a conta `deus@demo.xpertty.ao` (palavra-passe `demo1234`) mostra o Modo Deus com dados fictícios.

## 4. Engenharia reversa da JDP Med → o que a Xpertty Med cobre

Análise funcional do site público jdpmed.com.br (sem acesso ao código nem ao produto interno).

| JDP Med (promessa pública) | Xpertty Med |
|---|---|
| Gestão: "a clínica inteira na primeira tela" — atendimentos do dia, faturamento, procedimentos mais feitos | Dashboard com receita diária/semanal/mensal, meta do mês, agenda do dia, serviços com mais receita, faltas |
| Organização de leads: funil com valor por etapa, responsável e temperatura | Pipeline arrastável (6 etapas + perdido), valor por coluna, responsável, temperatura, próxima ação, histórico |
| CRM integrado ao WhatsApp (conversa → lead) | Webhook oficial cria lead a partir de mensagem recebida (ativo após ligar a conta Meta) |
| Orçamento parado vira follow-up | Indicador "parados há +3 dias", follow-ups em atraso no dashboard, automação de follow-up |
| Secretaria: agenda de toda a equipa, cada profissional na sua coluna, confirmações | Vista diária por profissional e semanal, confirmações, chegada, faltas, cancelamentos com motivo, bloqueio de conflitos |
| Financeiro sem planilha: entradas, saídas, contas a pagar/receber, meta do mês | Receitas/despesas, pagamentos parciais, métodos angolanos (Multicaixa Express, TPA…), resultado operacional, relatório mensal + CSV |
| Pacientes: ativos, sem retorno, aniversariantes | Segmentos Ativos / Sem retorno marcado / Aniversariantes / Inativos |
| Ficha de anamnese | Registos clínicos (anamnese, evolução, alergias) separados e protegidos |
| Sara AI: "pergunte quanto faturou" | Xpertty AI com dados reais, respeitando permissões, sem diagnóstico |
| Perfis e permissões avançadas, múltiplas unidades | 5 funções com RLS, acesso clínico granular, várias clínicas por utilizador |
| Controle de estoque, contratos digitais, anamnese por link | **Próximas fases** (ver abaixo) |

## 5. Próximas fases sugeridas

1. **Stock de materiais** (entradas, consumo por procedimento, alerta de mínimo).
2. **Anamnese por link** (formulário público com token, gravado na área clínica).
3. **Contratos/consentimentos digitais** com assinatura (Supabase Storage).
4. **Ativar WhatsApp**: cron que processa `message_outbox` e envia templates aprovados.
5. **Faturação legal**: a emissão de faturas em Angola exige software certificado pela AGT.
   A Xpertty Med regista receitas e imprime orçamentos ("não substitui fatura"); para faturar,
   integre um sistema certificado ou obtenha a certificação.
6. Testes automatizados (Vitest + testes SQL das políticas RLS) e CI.

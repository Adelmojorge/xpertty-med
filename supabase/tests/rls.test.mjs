// Testa as migrações num PostgreSQL embutido (PGlite): npm i -D @electric-sql/pglite && node supabase/tests/rls.test.mjs
import { PGlite } from '@electric-sql/pglite'
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import fs from 'fs'
const db = new PGlite({ extensions: { btree_gist, pgcrypto } })
await db.exec(`create schema auth; create table auth.users(id uuid primary key, email text);
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true),'')::uuid $$;
create role authenticated;`)
for (const f of ['0001_schema.sql','0002_rls.sql','0003_functions.sql']) {
  try { await db.exec(fs.readFileSync(new URL('../migrations/', import.meta.url).pathname+f,'utf8')); console.log('OK', f) }
  catch(e){ console.log('FAIL', f, e.message); process.exit(1) }
}
const A='00000000-0000-0000-0000-00000000000a', B='00000000-0000-0000-0000-00000000000b'
await db.exec(`insert into auth.users values ('${A}','a@x.ao'),('${B}','b@x.ao');
grant usage on schema public to authenticated; grant all on all tables in schema public to authenticated; grant all on all sequences in schema public to authenticated;`)
const as = async (uid, sql) => { await db.exec(`set test.uid='${uid}'; set role authenticated;`); try { return await db.query(sql) } finally { await db.exec('reset role') } }
const ca = (await as(A, `select create_clinic('Clinica A','dentaria','Luanda','+244','Ana') id`)).rows[0].id
const cb = (await as(B, `select create_clinic('Clinica B','medica','Benguela','+244','Bruno') id`)).rows[0].id
console.log('B vê clínicas:', (await as(B, 'select name from clinics')).rows)
const prof = (await as(A, `insert into professionals(clinic_id,name) values('${ca}','Dr X') returning id`)).rows[0].id
const pat = (await as(A, `insert into patients(clinic_id,name) values('${ca}','Paciente 1') returning id`)).rows[0].id
console.log('B vê pacientes de A:', (await as(B, 'select * from patients')).rows.length)
await as(A, `insert into appointments(clinic_id,patient_id,professional_id,starts_at,ends_at) values('${ca}','${pat}','${prof}','2026-12-01 09:00+01','2026-12-01 09:30+01')`)
try { await as(A, `insert into appointments(clinic_id,patient_id,professional_id,starts_at,ends_at) values('${ca}','${pat}','${prof}','2026-12-01 09:15+01','2026-12-01 09:45+01')`); console.log('CONFLITO NÃO BLOQUEADO') } catch(e){ console.log('Conflito bloqueado:', e.message.slice(0,60)) }
const q = (await as(A, `insert into quotes(clinic_id,patient_id) values('${ca}','${pat}') returning id, number`)).rows[0]
await as(A, `insert into quote_items(clinic_id,quote_id,description,unit_price,quantity) values('${ca}','${q.id}','Implante',100000,2)`)
await as(A, `update quotes set discount_amount=50000 where id='${q.id}'`)
console.log('Totais:', (await as(A, `select * from quote_totals`)).rows)
const tx = (await as(A, `select approve_quote('${q.id}') tx`)).rows[0].tx
await as(A, `insert into payments(clinic_id,transaction_id,amount) values('${ca}','${tx}',60000)`)
console.log('Tx após parcial:', (await as(A, `select amount,paid_amount,status from transactions`)).rows)
try { await as(A, `insert into payments(clinic_id,transaction_id,amount) values('${ca}','${tx}',999999)`) } catch(e){ console.log('Excesso bloqueado:', e.message) }
await as(A, `insert into clinic_invitations(clinic_id,email,full_name,role) values('${ca}','b@x.ao','Bruno','receptionist')`)
console.log('Convites aceites por B:', (await as(B, `select accept_invitations() n`)).rows)
console.log('B (recepção em A) vê transações de A:', (await as(B, `select * from transactions where clinic_id='${ca}'`)).rows.length)
const q2 = (await as(B, `insert into quotes(clinic_id,patient_id) values('${ca}','${pat}') returning id`)).rows[0].id
await as(B, `insert into quote_items(clinic_id,quote_id,description,unit_price) values('${ca}','${q2}','X',100000)`)
try { await as(B, `update quotes set discount_amount=30000 where id='${q2}'`); console.log('DESCONTO NÃO BLOQUEADO') } catch(e){ console.log('Desconto recepção bloqueado:', e.message) }
console.log('KPI:', (await as(A, `select kpi_summary('${ca}','2020-01-01','2030-01-01') k`)).rows[0].k)

// Testa 0001–0004 (Modo Deus, suspensão, permissões) em PGlite: npm i -D @electric-sql/pglite && node supabase/tests/admin.test.mjs
import { PGlite } from '@electric-sql/pglite'
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import fs from 'fs'
const db = new PGlite({ extensions: { btree_gist, pgcrypto } })
await db.exec(`create schema auth; create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz default now(), raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz);
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true),'')::uuid $$;
create role authenticated; create role anon;`)
for (const f of ['0001_schema.sql','0002_rls.sql','0003_functions.sql','0004_grants_admin.sql'])
  { try { await db.exec(fs.readFileSync(new URL('../migrations/', import.meta.url).pathname+f,'utf8')); console.log('OK', f) } catch(e){ console.log('FAIL', f, e.message); process.exit(1) } }
const A='00000000-0000-0000-0000-00000000000a', B='00000000-0000-0000-0000-00000000000b', G='00000000-0000-0000-0000-00000000000c'
await db.exec(`insert into auth.users(id,email) values ('${A}','a@x.ao'),('${B}','b@x.ao'),('${G}','adelmojorgee@gmail.com')`)
const as = async (uid, sql) => { await db.exec(`set test.uid='${uid}'; set role authenticated;`); try { return await db.query(sql) } finally { await db.exec('reset role') } }
const ca = (await as(A, `select create_clinic('Clinica A','dentaria','Luanda','','Ana') id`)).rows[0].id
await as(A, `insert into patients(clinic_id,name) values('${ca}','P1')`)
console.log('A vê clínica:', (await as(A,'select name from clinics')).rows.length)
console.log('B vê clínicas:', (await as(B,'select name from clinics')).rows.length)
console.log('G admin?', (await as(G,'select is_platform_admin() x')).rows[0].x, '| B admin?', (await as(B,'select is_platform_admin() x')).rows[0].x)
console.log('G vê clínicas/pacientes:', (await as(G,'select count(*) n from clinics')).rows[0].n, (await as(G,'select count(*) n from patients')).rows[0].n)
await as(A, `insert into patient_clinical_records(clinic_id,patient_id,content) select '${ca}', id, 'x' from patients`)
console.log('G vê registos clínicos:', (await as(G,'select count(*) n from patient_clinical_records')).rows[0].n, '| A vê:', (await as(A,'select count(*) n from patient_clinical_records')).rows[0].n)
console.log('admin_clinics:', (await as(G,'select name, owner_email, members, patients from admin_clinics()')).rows)
console.log('admin_users:', (await as(G,'select email, is_admin, clinics from admin_users()')).rows.length)
try { await as(B,'select * from admin_clinics()'); console.log('FALHA: B acedeu') } catch(e) { console.log('B bloqueado:', e.message) }
await as(G, `select admin_update_clinic('${ca}','suspensa','premium','teste')`)
console.log('A suspensa vê clínica:', (await as(A,'select status from clinics')).rows, '| pacientes:', (await as(A,'select count(*) n from patients')).rows[0].n)
await as(G, `select admin_update_clinic('${ca}','ativa',null,null)`)
const p = (await as(A,'select id from patients limit 1')).rows[0].id
const q = (await as(A, `insert into quotes(clinic_id,patient_id) values('${ca}','${p}') returning id`)).rows[0].id
await as(A, `insert into quote_items(clinic_id,quote_id,description,unit_price) values('${ca}','${q}','X',1000)`)
await as(A, `insert into clinic_invitations(clinic_id,email,full_name,role) values('${ca}','b@x.ao','B','receptionist')`)
await as(B, `select accept_invitations()`)
console.log('Recepção aprova orçamento:', (await as(B, `select approve_quote('${q}') tx`)).rows[0].tx ? 'ok' : 'falhou')
try { await as(G, `select admin_delete_clinic('${ca}','errado')`) } catch(e) { console.log('Delete nome errado:', e.message) }
await as(G, `select admin_delete_clinic('${ca}','Clinica A')`); console.log('Após delete:', (await as(G,'select count(*) n from clinics')).rows[0].n, (await as(G,'select count(*) n from patients')).rows[0].n)

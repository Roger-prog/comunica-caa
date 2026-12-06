// Loopback test harness. PostgreSQL runs the project's migrations, RLS and RPCs.
// The HTTP subset below is intentionally limited to operations used by the UI.
import {PGlite} from '@electric-sql/pglite';
import {readFile,readdir} from 'node:fs/promises';
import {bootstrap} from '../../supabase/tests/local-schema.mjs';
export const family='11111111-1111-4111-8111-111111111111',professional='22222222-2222-4222-8222-222222222222',child='33333333-3333-4333-8333-333333333333';
export async function database(path){
 const db=new PGlite(path);
 const dir=new URL('../../supabase/migrations/',import.meta.url);
 const files=(await readdir(dir)).filter(x=>/^\d+_.*\.sql$/.test(x)).sort();
 if(!(await db.query("select to_regclass('auth.users') as t")).rows[0].t){
 await bootstrap(db);
 await db.exec('create role service_role;alter table auth.users add column encrypted_password text;create table lab_applied(name text primary key)');
 }
 for(const name of files){
 if((await db.query('select 1 from lab_applied where name=$1',[name])).rows.length)continue;
 await db.exec(await readFile(new URL(name,dir),'utf8'));
 await db.query('insert into lab_applied values($1)',[name]);
 }
 if(!(await db.query('select 1 from auth.users')).rows.length)await db.transaction(async tx=>{
 for(const [id,email,nome,role] of [[family,'familia@example.test','Marina','responsavel'],[professional,'profissional@example.test','Joana','fonoaudiologo']]){
 await tx.query("insert into auth.users(id,email,raw_user_meta_data,email_confirmed_at,encrypted_password) values($1,$2,$3,now(),'local-only')",[id,email,{nome,role,consent:true}]);
 }
 await tx.query("insert into criancas(id,usuario_id,nome) values($1,$2,'Alex')",[child,family]);
 await tx.query("insert into caa_members(crianca_id,professional_id,board_access,approved_at) values($1,$2,true,now())",[child,professional]);
 });
 return db;
}
function ident(s){if(!/^[a-z_][a-z0-9_]*$/.test(s))throw Error('invalid identifier');return '"'+s+'"'}
export async function rest(db,claims,url,method,body,headers){
 return db.transaction(async tx=>{
 await tx.query("select set_config('request.jwt.claims',$1,true)",[JSON.stringify(claims||{})]);
 await tx.exec(claims?'set local role authenticated':'set local role anon');
 const params=[],bind=x=>{params.push(x);return '$'+params.length};
 const q=url.searchParams,name=url.pathname.split('/').at(-1),table='public.'+ident(name);
 const single=headers.accept?.includes('vnd.pgrst.object');
 let sql,scalar=false;
 if(url.pathname.startsWith('/rest/v1/rpc/')){
 const info=(await tx.query("select proretset,typtype,typname from pg_proc join pg_type on pg_type.oid=prorettype where pronamespace='public'::regnamespace and proname=$1",[name])).rows[0];
 if(!info||name==='caa_mode_service')throw Error('unknown function');
 const args=Object.entries(method==='GET'?Object.fromEntries(q):body).filter(([k])=>!['select','limit','offset','order'].includes(k)).map(([k,v])=>ident(k)+'=>'+bind(v)).join(',');
 scalar=!info.proretset&&info.typtype!=='c'&&info.typname!=='record';
 sql='select * from '+table+'('+args+')';
 }else{
 const filters=[];
 for(const [key,value] of q){
 if(['select','order','limit','offset','on_conflict'].includes(key))continue;
 const pos=value.indexOf('.'),op=value.slice(0,pos),val=value.slice(pos+1),column=ident(key);
 if(op==='is'&&val==='null')filters.push(column+' is null');
 else if(op==='not'&&val==='is.null')filters.push(column+' is not null');
 else if(op==='in'&&/^\([\w,-]+\)$/.test(val))filters.push(column+' in ('+val.slice(1,-1).split(',').map(bind).join(',')+')');
 else {const operator=new Map([['eq','='],['neq','<>'],['lte','<='],['gte','>='],['gt','>'],['lt','<']]).get(op);if(!operator)throw Error('unsupported filter');filters.push(column+operator+bind(val))}
 }
 const where=filters.length?' where '+filters.join(' and '):'';
 if(method==='GET'||method==='HEAD'){
 const order=(q.get('order')||'').split(',').filter(Boolean).map(x=>ident(x.split('.')[0])+(x.includes('.desc')?' desc':' asc'));
 sql='select * from '+table+where+(order.length?' order by '+order.join(','):'')+' limit '+bind(Math.min(1000,Number(q.get('limit')||1000)))+' offset '+bind(Number(q.get('offset')||0));
 }else if(method==='POST'){
 const rows=Array.isArray(body)?body:[body],keys=Object.keys(rows[0]);
 sql='insert into '+table+' ('+keys.map(ident)+') values '+rows.map(r=>'('+keys.map(k=>bind(r[k]))+')').join(',')+' returning *';
 }else if(method==='PATCH'&&where)sql='update '+table+' set '+Object.entries(body).map(([k,v])=>ident(k)+'='+bind(v)).join(',')+where+' returning *';
 else if(method==='DELETE'&&where)sql='delete from '+table+where+' returning *';
 else throw Error('unsupported operation');
 }
 const {rows}=await tx.query(sql,params);
 if(scalar)return Object.values(rows[0])[0]??null;
 if(single&&rows.length!==1)throw Object.assign(Error('single row required'),{code:'PGRST116',details:'The result contains '+rows.length+' rows'});
 return single?rows[0]:rows;
 });
}

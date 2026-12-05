import assert from 'node:assert/strict';
import test from 'node:test';
import { modeAction } from '../../api/communication-mode.ts';

const uid='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
const sid='bbbbbbbb-bbbb-4bbb-abbb-bbbbbbbbbbbb';
const token='header.'+Buffer.from(JSON.stringify({sub:uid,session_id:sid,role:'authenticated'})).toString('base64url')+'.sig';
const env={VITE_SUPABASE_URL:'https://example.test',VITE_SUPABASE_PUBLISHABLE_KEY:'public',SUPABASE_SECRET_KEY:'secret',
 COMMUNICATION_MODE_SECRET:'x'.repeat(32),RESEND_API_KEY:'mail',COMMUNICATION_MODE_FROM:'sender@example.org'};
test('API verifica identidade, compara login só ao criar, usa Argon2id e não devolve código ou hash',async t=>{
 let hash,mail,stored,login=0;
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  const body=init.body && JSON.parse(init.body);
  if(url.endsWith('/user'))return Response.json({id:uid,email:'ana@example.org',email_confirmed_at:'yes'});
  if(url.includes('/token?')){login++;return Response.json({error_code:'invalid_credentials'},{status:400})}
  if(url.includes('resend.com')){mail=body;return Response.json({id:'message'})}
  assert.equal(body.u,uid);
  assert.equal(body.s,sid);
  if(body.p.action==='prepare')return Response.json({hash,hasLogin:true});
  if(body.p.action==='send')stored=body.p;
  if(body.p.action==='setup')hash=body.p.hash;
  return Response.json({configured:true,locked:true});
 });
 const run=input=>modeAction(token,input,'ip',env);
 const password='abc longo 123';
 await run({action:'setup',password,confirmation:password});
 assert.match(hash,/argon2id/);
 await assert.rejects(run({action:'exit',password:'outra senha'}));
 await run({action:'exit',password});
 assert.equal(login,1);
 const result=await run({action:'send',email:'attacker@example.org'});
 assert.deepEqual(mail.to,['ana@example.org']);
 assert.equal(result.email,'a***@example.org');
 assert.match(mail.text,/\b\d{6}\b/);
 assert.equal(stored.digest.length,64);
 assert.deepEqual(Object.keys(result).sort(),['challenge','email']);
 await assert.rejects(run({action:'prepare'}));
});

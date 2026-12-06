import http from 'node:http';
import {randomUUID,randomBytes} from 'node:crypto';
import {readFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {database,rest,family,professional} from './database.mjs';
import {handleCommunicationMode} from '../../api/communication-mode.ts';
import {fileURLToPath} from 'node:url';
const root=path.resolve('node_modules/.cache/comunica-lab');
const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
const escapeHtml=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export async function start({port=4186,persist=false}={}){
 const db=await database(persist?path.join(root,'db'):undefined);
 const tokens=new Map(),refresh=new Map();
 let inbox='';
 const env={VITE_SUPABASE_URL:'https://lab.invalid',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_lab',SUPABASE_SECRET_KEY:'sb_secret_'+randomUUID(),COMMUNICATION_MODE_SECRET:randomBytes(32).toString('hex'),COMMUNICATION_MODE_FROM:'laboratorio@example.test',RESEND_API_KEY:'local'};
 const auth=async(url,body,token)=>{
 const current=tokens.get(token);
 if(url.pathname.endsWith('/token')){
 const old=refresh.get(body.refresh_token);
 const email=old?.user.email??body.email;
 const id=email==='familia@example.test'?family:email==='profissional@example.test'?professional:null;
 if(!id||(!old&&body.password!=='ComunicaLocal!24'))return Response.json({error_code:'invalid_credentials',msg:'Dados de teste inválidos'},{status:400});
 const sid=old?.claims.session_id??randomUUID(),now=Math.floor(Date.now()/1000);
 if(!old)await db.query('insert into auth.sessions(id,user_id) values($1,$2)',[sid,id]);
 const user={id,email,role:'authenticated',aud:'authenticated',email_confirmed_at:new Date().toISOString(),app_metadata:{provider:'email'},user_metadata:{}};
 const claims={sub:id,session_id:sid,role:'authenticated',aud:'authenticated',iat:now,exp:now+3600};
 const access_token=encode({alg:'HS256',typ:'JWT'})+'.'+encode(claims)+'.'+randomBytes(32).toString('base64url'),refresh_token=randomUUID();
 const value={user,claims,refresh_token};tokens.set(access_token,value);refresh.delete(body.refresh_token);refresh.set(refresh_token,value);
 return Response.json({user,access_token,refresh_token,expires_in:3600,token_type:'bearer'});
 }
 if(!current||current.claims.exp<=Date.now()/1000)return Response.json({msg:'Sessão inválida'},{status:401});
 if(url.pathname.endsWith('/user'))return Response.json(current.user);
 if(url.pathname.endsWith('/logout')){
 await db.query('delete from auth.sessions where id=$1',[current.claims.session_id]);
 for(const [k,v] of tokens)if(v.claims.session_id===current.claims.session_id){tokens.delete(k);refresh.delete(v.refresh_token)}
 return new Response(null,{status:204});
 }
 return Response.json({msg:'Serviço externo indisponível no laboratório'},{status:501});
 };
 // No outgoing email or remote authentication. Exercise the actual API and SQL.
 const transport=async(input,init)=>{
 const url=new URL(input),body=init.body?JSON.parse(init.body):{};
 if(url.href==='https://api.resend.com/emails'){inbox=body.text;return Response.json({id:randomUUID()})}
 if(url.origin!=='https://lab.invalid')throw Error('blocked');
 if(url.pathname.startsWith('/auth/v1/'))return auth(url,body,init.headers.Authorization?.slice(7));
 if(url.pathname!=='/rest/v1/rpc/caa_mode_service'||init.headers.apikey!==env.SUPABASE_SECRET_KEY)throw Error('blocked');
 const result=await db.transaction(async tx=>{await tx.exec('set local role service_role');return tx.query('select public.caa_mode_service($1,$2,$3) as data',[body.u,body.s,body.p])});
 return Response.json(result.rows[0].data);
 };
 let origin;
 const server=http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');
 const json=(value,status=200)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(value))};
 if('http://'+req.headers.host!==origin||(req.headers.origin&&req.headers.origin!==origin)||req.headers['sec-fetch-site']==='cross-site')return json({},403);
 const url=new URL(req.url,origin),p=url.pathname;
 try{
 if(p==='/api/communication-mode')return await handleCommunicationMode(req,res,env,transport);
 if(p.startsWith('/auth/v1/')||p.startsWith('/rest/v1/')){
 let raw='';req.setEncoding('utf8');for await(const chunk of req){raw+=chunk;if(raw.length>1000000)return json({},413)}
 const body=raw?JSON.parse(raw):{},token=req.headers.authorization?.slice(7);
 if(p.startsWith('/auth/')){const r=await auth(url,body,token);res.writeHead(r.status,{'Content-Type':'application/json'});return res.end(await r.text())}
 const session=tokens.get(token);
 const claims=session&&session.claims.exp>Date.now()/1000?session.claims:null;
 return json(await rest(db,claims,url,req.method,body,req.headers));
 }
 if(p==='/laboratorio'){
 res.setHeader('Content-Type','text/html;charset=utf-8');
 return res.end(`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Comunica · Testes locais</title><style>body{max-width:620px;margin:6vh auto;padding:24px;background:#f7f4ff;color:#251644;font:18px/1.6 system-ui}section{background:white;border-radius:20px;padding:24px}a{color:#53288c}strong{overflow-wrap:anywhere}</style><h1>Comunica CAA 2</h1><section><h2>Teste neste computador</h2><p>Use apenas dados fictícios. As mudanças ficam no banco local.</p><p>Família · <strong>familia@example.test</strong><br>Profissional · <strong>profissional@example.test</strong><br>Senha de teste · <strong>ComunicaLocal!24</strong></p><a href="/login" target="_blank" rel="noopener">Abrir o aplicativo em outra aba</a><h2>Caixa de entrada de teste</h2><p>${escapeHtml(inbox)||'Nenhum código solicitado desde a abertura do servidor.'}</p><a href="/laboratorio">Atualizar caixa de entrada</a><p>Solicite o código em Esqueci minha senha dentro do Modo Comunicação. Nenhum e-mail sai deste computador. Google, cadastro, recuperação do login e arquivos privados dependem de outros serviços.</p></section></html>`);
 }
 const dist=path.resolve(root,'dist');
 const pathname=decodeURIComponent(p);
 let file=path.resolve(dist,'.'+(path.extname(pathname)?pathname:'/index.html'));
 if(!file.startsWith(dist+path.sep))return json({},404);
 if(p.startsWith('/api/')){
 const id=url.searchParams.get('id');
 if(p!=='/api/arasaac-image'||!/^\d{1,8}$/.test(id))return json({},404);
 file=path.join(root,'images',id+'.png');
 try{await readFile(file)}catch{
 const r=await fetch('https://static.arasaac.org/pictograms/'+id+'/'+id+'_500.png',{redirect:'error',signal:AbortSignal.timeout(6000)});
 if(!r.ok||!r.headers.get('content-type')?.startsWith('image/png'))return json({},404);
 const {writeFile}=await import('node:fs/promises');await writeFile(file,new Uint8Array(await r.arrayBuffer()));
 }
 }
 const data=await readFile(file);
 res.setHeader('Content-Type',({'.html':'text/html;charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2','.webmanifest':'application/manifest+json','.mp3':'audio/mpeg','.wasm':'application/wasm','.json':'application/json'})[path.extname(file)]||'application/octet-stream');
 res.end(data);
 }catch(e){if(!p.startsWith('/api/arasaac-image'))console.warn(req.method,p,e.code||e.name);json({code:e.code||'LAB',message:'Operação indisponível no laboratório',details:e.details},e.code==='PGRST116'?406:400)}
 });
 try {
 await new Promise((resolve,reject)=>server.once('error',reject).listen(port,'127.0.0.1',resolve));
 }catch(error){await db.close();throw error}
 origin='http://127.0.0.1:'+server.address().port;
 return {url:origin,mail:()=>inbox,close:async()=>{const closed=new Promise(resolve=>server.close(resolve));server.closeAllConnections();await closed;await db.close()}};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 await mkdir(path.join(root,'images'),{recursive:true});
 const lab=await start({persist:true});console.log(lab.url+'/laboratorio');
 for(const signal of ['SIGINT','SIGTERM'])process.once(signal,async()=>{await lab.close();process.exit(0)});
}

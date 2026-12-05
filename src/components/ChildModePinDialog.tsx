import {useEffect,useRef,useState} from "react";
import {Eye,EyeOff} from "lucide-react";
import type {useChildMode} from "../hooks/useChildMode";
type Props={state:ReturnType<typeof useChildMode>};
export function ChildModePinDialog({state}:Props){return state.dialogMode?<Form key={state.dialogMode} state={state}/>:null}
function Form({state}:Props){
 const ref=useRef<HTMLDialogElement>(null);
 const [step,setStep]=useState<"password"|"code"|"reset">("password");
 const [password,pw]=useState(""),[confirmation,confirm]=useState(""),[code,setCode]=useState("");
 const [challenge,setChallenge]=useState(""),[grant,setGrant]=useState(""),[email,setEmail]=useState("");
 const [visible,show]=useState(false),[busy,setBusy]=useState(false),[error,fail]=useState(""),[seconds,tick]=useState(0);
 const setup=state.dialogMode==="setup", creating=setup||step==="reset";
 useEffect(()=>{const el=ref.current!;el.showModal?.();return ()=>el.close?.()},[]);
 useEffect(()=>{ref.current?.querySelector("input")?.focus()},[step]);
 useEffect(()=>{if(seconds){const id=setTimeout(()=>tick(seconds-1),1000);return ()=>clearTimeout(id)}},[seconds]);
 function clear(){pw("");confirm("");setCode("");show(false)}
 async function submit(send=false){
   if(busy)return;
   setBusy(true);fail("");
   try{
     if(send){const r=await state.request({action:"send"});setChallenge(r.challenge);setEmail(r.email);tick(60);clear();setStep("code")}
     else if(step==="code"){const r=await state.request({action:"verify",challenge,code});setGrant(r.grant);clear();setStep("reset")}
     else {
       if(creating&&confirmation!==password)throw Error("As senhas não coincidem.");
       if(creating&&password.length<8)throw Error("Use pelo menos oito caracteres.");
       await state.request({action:step==="reset"?"reset":state.dialogMode!,password,confirmation,grant});
       if(step==="reset"){clear();setGrant("");setStep("password")}
     }
   }catch(e){fail(e instanceof Error?e.message:"Tente novamente.")}finally{setBusy(false)}
 }
 return <dialog ref={ref} open={typeof HTMLDialogElement==="undefined"||!HTMLDialogElement.prototype.showModal?true:undefined} aria-labelledby="mode-title" className="m-auto w-[min(92vw,28rem)] rounded-3xl p-6 backdrop:bg-black/50" onCancel={e=>{e.preventDefault();if(!busy)state.cancelDialog()}}>
 <form className="grid gap-4" onSubmit={e=>{e.preventDefault();void submit()}}>
 <h2 id="mode-title" className="text-2xl font-bold">Modo Comunicação</h2>
 {step==="code"?<><p>Código enviado para {email}. Válido por dez minutos.</p><label>Código de seis dígitos<input className="input-field" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required maxLength={6} value={code} onChange={e=>setCode(e.target.value)}/></label>
 <button type="button" className="button-secondary" disabled={busy||seconds>0} onClick={()=>void submit(true)}>Reenviar código {seconds?("em "+seconds+" s"):""}</button></>:<>
 {creating&&<p>Escolha uma senha exclusiva de pelo menos oito caracteres, diferente da senha de login.</p>}
 <label>{creating?"Nova senha":"Senha do Modo Comunicação"}<input className="input-field" required maxLength={128} autoComplete={creating?"new-password":"off"} type={visible?"text":"password"} value={password} onChange={e=>pw(e.target.value)}/></label>
 {creating&&<label>Confirmar senha<input className="input-field" required maxLength={128} autoComplete="new-password" type={visible?"text":"password"} value={confirmation} onChange={e=>confirm(e.target.value)}/></label>}
 <button type="button" className="board-control" aria-pressed={visible} onClick={()=>show(!visible)}>{visible?<EyeOff/>:<Eye/>}{visible?"Ocultar senha":"Mostrar senha"}</button>
 {!creating&&<button type="button" disabled={busy} className="min-h-12 underline" onClick={()=>void submit(true)}>Esqueci minha senha</button>}</>}
 {error&&<p role="alert">{error}</p>}
 <button className="button-primary" disabled={busy}>{busy?"Aguarde…":step==="code"?"Verificar código":step==="reset"?"Salvar senha":setup?"Salvar e entrar":state.dialogMode==="exit"?"Sair":"Entrar"}</button>
 <button type="button" className="button-secondary" disabled={busy} onClick={state.cancelDialog}>Cancelar</button>
 </form></dialog>
}

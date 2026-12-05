import {fireEvent,render,screen,waitFor} from "@testing-library/react";
import {afterEach,it,expect,vi} from "vitest";
import {ChildModePinDialog} from "./ChildModePinDialog";
import {useChildMode} from "../hooks/useChildMode";
afterEach(()=>vi.unstubAllGlobals());
function App(){
 const state=useChildMode("token",true);
 return <><button onClick={state.requestUnlock}>Abrir</button><ChildModePinDialog state={state}/></>;
}
it("recupera por código e volta a pedir a senha de saída",async()=>{
 const responses=[{configured:true,locked:true},{email:"a***@exemplo.org",challenge:"id"},{grant:"grant"},{configured:true,locked:true}];
 const fetch=vi.fn(async()=>Response.json(responses.shift()));
 vi.stubGlobal("fetch",fetch);
 render(<App/>);
 await waitFor(()=>expect(fetch).toHaveBeenCalled());
 fireEvent.click(screen.getByText("Abrir"));
 fireEvent.click(screen.getByText("Esqueci minha senha"));
 expect(await screen.findByText(/a\*\*\*@exemplo.org/)).toBeVisible();
 expect(screen.getByText(/Reenviar/)).toBeDisabled();
 fireEvent.change(screen.getByLabelText("Código de seis dígitos"),{target:{value:"004321"}});
 fireEvent.click(screen.getByText("Verificar código"));
 fireEvent.change(await screen.findByLabelText("Nova senha"),{target:{value:"senha nova"}});
 fireEvent.change(screen.getByLabelText("Confirmar senha"),{target:{value:"senha errada"}});
 fireEvent.click(screen.getByText("Salvar senha"));
 expect(await screen.findByRole("alert")).toHaveTextContent(/coincidem/);
 fireEvent.change(screen.getByLabelText("Confirmar senha"),{target:{value:"senha nova"}});
 fireEvent.click(screen.getByText("Salvar senha"));
 expect(await screen.findByLabelText("Senha do Modo Comunicação")).toHaveValue("");
 expect(screen.getByText("Sair")).toBeVisible();
});

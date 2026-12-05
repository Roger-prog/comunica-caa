import {act, renderHook, waitFor} from "@testing-library/react";
import {afterEach,expect,it,vi} from "vitest";
import {useChildMode} from "./useChildMode";
afterEach(()=>vi.unstubAllGlobals());
it("restaura a proteção antes de abrir painéis e mantém a prancha se a rede falhar",async()=>{
  const fetch=vi.fn().mockResolvedValueOnce(Response.json({configured:true,locked:true})).mockRejectedValue(new Error());
  vi.stubGlobal("fetch",fetch);
  const {result}=renderHook(()=>useChildMode("token",true));
  expect(result.current.isChildMode).toBe(true);
  await waitFor(()=>expect(result.current.checking).toBe(false));
  act(()=>result.current.requestUnlock());
  await act(async()=>{await expect(result.current.request({action:"exit",password:"incorreta"})).rejects.toThrow()});
  act(()=>result.current.cancelDialog());
  expect(result.current.isChildMode).toBe(true);
});

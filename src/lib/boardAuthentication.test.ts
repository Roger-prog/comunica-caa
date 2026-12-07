import { beforeEach, expect, it, vi } from "vitest";
import { saveBoardSettings, saveCustomSymbol, saveCatalogOverride, DEFAULT_BOARD_SETTINGS } from "./patientBoard";
vi.mock("./supabase", () => ({ supabase: null }));
beforeEach(() => {
  localStorage.clear();
  sessionStorage.setItem("comunica-demo-auth-v1", "responsavel");
});
it.each(["real-patient", "demo", "demo-other"])("requires a connected account for board writes to %s even with stale demo flags", async (id) => {
  await expect(saveBoardSettings(id, DEFAULT_BOARD_SETTINGS, 0)).rejects.toThrow();
  await expect(saveCustomSymbol(id, null, {label:"Thor", speechText:"Thor", categories:["animais"], arasaacId:null, imagePath:null, photo:new Blob(["photo"],{type:"image/png"}), photoAuthorized:true, hidden:false})).rejects.toThrow();
  await expect(saveCatalogOverride(id,"eu",7114)).rejects.toThrow();
  expect(localStorage.length).toBe(0);
});

import { useState } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { VoicePicker } from "./VoicePicker";
import { browserVoiceURI } from "../lib/browserVoices";
import { normalizeBoardSettings } from "../lib/patientBoardModel";

const online = { voiceURI: "fabricante-natural", name: "Francisca Natural", lang: "pt-BR", localService: false };
const local = { voiceURI: "sistema", name: "Voz do sistema", lang: "pt-BR", localService: true };

function Fixture({ initial = "" }: { initial?: string }) {
  const [voice, setVoice] = useState(initial);
  return <VoicePicker value={voice} onChange={setVoice} browserVoices={[local, online,
    { voiceURI: "pt-PT", name: "Portugal", lang: "pt-PT", localService: true }]} />;
}

it("só apresenta a voz online após autorização e mantém a escolha específica na prancha", () => {
  render(<Fixture />);
  const picker = screen.getByRole("combobox", { name: "Voz da prancha" });
  expect(picker).toHaveValue("pt_BR-faber-medium");
  expect(screen.getByRole("checkbox")).not.toBeChecked();
  expect(screen.queryByRole("option", { name: /Francisca Natural/ })).not.toBeInTheDocument();
  expect(screen.queryByRole("option", { name: /Portugal/ })).not.toBeInTheDocument();
  expect(screen.getByText(/o texto poderá ser enviado/)).toBeVisible();
  fireEvent.click(screen.getByRole("checkbox"));
  expect(picker).toHaveValue("pt_BR-faber-medium");
  const group = screen.getByRole("group", { name: "Vozes do navegador (pt-BR)" });
  expect(within(group).getAllByRole("option")[0]).toHaveValue(browserVoiceURI(online));
  fireEvent.change(picker, { target: { value: browserVoiceURI(online) } });
  expect(normalizeBoardSettings({ voiceURI: (picker as HTMLSelectElement).value }).voiceURI).toBe(browserVoiceURI(online));
  fireEvent.click(screen.getByRole("checkbox"));
  expect(picker).toHaveValue("pt_BR-faber-medium");
  expect(screen.queryByRole("option", { name: /Francisca Natural/ })).not.toBeInTheDocument();
});

it("recupera a escolha online salva junto do aviso e da opção de revogar", () => {
  render(<Fixture initial={browserVoiceURI(online)} />);
  expect(screen.getByRole("checkbox")).toBeChecked();
  expect(screen.getByRole("combobox")).toHaveValue(browserVoiceURI(online));
});

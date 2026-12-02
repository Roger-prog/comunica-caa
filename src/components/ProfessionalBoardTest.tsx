import { useEffect, useMemo, useRef } from "react";
import { useSpeech } from "../hooks/useSpeech";
import { applyPatientBoard } from "../lib/boardPresentation";
import type { PatientBoard } from "../lib/patientBoardModel";
import { CommunicationBoard } from "./CommunicationBoard";

const ignoreActivity = () => {};

/** Render only after the dashboard has loaded the patient's board with the authorized account. */
export function ProfessionalBoardTest({ patientId, patientName, board, onExit }: {
  patientId: string;
  patientName: string;
  board: PatientBoard;
  onExit: () => void;
}) {
  const catalog = useMemo(() => applyPatientBoard(board), [board]);
  const { voiceURI, rate } = board.settings;
  const speech = useSpeech(undefined, `${patientId}/test/${voiceURI}/${rate}`);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => { heading.current?.focus(); }, [patientId]);

  return <section aria-label="Modo de teste da prancha" className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 ref={heading} tabIndex={-1} className="min-w-0 break-words font-semibold">Prancha de {patientName}</h3>
      <button type="button" className="button-secondary" onClick={() => { speech.stop(); onExit(); }}>
        Desativar modo de teste
      </button>
    </div>
    <CommunicationBoard key={patientId} speech={speech} onSelect={ignoreActivity} onPlayback={ignoreActivity}
      catalog={catalog} settings={board.settings} voiceURI={voiceURI} rate={rate} largeCards={false} testMode />
  </section>;
}

import { useEffect, useMemo, useRef, useState } from "react";
import type { Pictogram } from "../data/pictograms";
import { useSpeech } from "../hooks/useSpeech";
import { nextActivitySession, type ActivitySession } from "../lib/activityEvents";
import { applyPatientBoard } from "../lib/boardPresentation";
import { saveBoardSettings, type PatientBoard } from "../lib/patientBoard";
import { CommunicationBoard } from "./CommunicationBoard";

export function ProfessionalBoardSession({
  patientId,
  patientName,
  board,
  offlineSnapshot = false,
  onRecordSelection,
  onRecordPlayback,
  onBoardChanged,
  onExit,
}: {
  patientId: string;
  patientName: string;
  board: PatientBoard;
  offlineSnapshot?: boolean;
  onRecordSelection: (pictogram: Pictogram, sessionId: string) => Promise<void>;
  onRecordPlayback: (message: string, sessionId: string) => Promise<void>;
  onBoardChanged: () => void;
  onExit: () => void;
}) {
  const catalog = useMemo(() => applyPatientBoard(board), [board]);
  const { voiceURI, rate } = board.settings;
  const speech = useSpeech(undefined, `${patientId}/session/${voiceURI}/${rate}`);
  const heading = useRef<HTMLHeadingElement>(null);
  const sessionRef = useRef<ActivitySession | undefined>(undefined);
  const [recordError, setRecordError] = useState<string | null>(null);
  const historyEnabled = board.settings.historyRecording !== false;

  useEffect(() => {
    sessionRef.current = undefined;
    setRecordError(null);
    heading.current?.focus();
  }, [patientId]);

  function currentSessionId() {
    const next = nextActivitySession(sessionRef.current);
    sessionRef.current = next;
    return next.id;
  }

  function handleSelect(pictogram: Pictogram) {
    if (!historyEnabled || offlineSnapshot) return;
    setRecordError(null);
    void onRecordSelection(pictogram, currentSessionId()).catch((error: unknown) => {
      setRecordError(error instanceof Error ? error.message : "Não foi possível registrar a atividade.");
    });
  }

  function handlePlayback(message: string) {
    if (!historyEnabled || offlineSnapshot) return;
    setRecordError(null);
    void onRecordPlayback(message, currentSessionId()).catch((error: unknown) => {
      setRecordError(error instanceof Error ? error.message : "Não foi possível registrar a mensagem.");
    });
  }

  return (
    <section aria-label="Uso da prancha do paciente" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 ref={heading} tabIndex={-1} className="min-w-0 break-words font-semibold">
            Prancha de {patientName}
          </h3>
          <p className="text-xs text-stone-600">
            {offlineSnapshot
              ? "Cópia offline desta sessão (somente leitura)."
              : historyEnabled
                ? "As seleções e mensagens desta prancha são registradas no histórico do paciente."
                : "O registro de histórico está pausado para este paciente."}
          </p>
        </div>
        <button
          type="button"
          className="button-secondary"
          onClick={() => {
            speech.stop();
            onExit();
          }}
        >
          Fechar prancha
        </button>
      </div>
      {recordError && (
        <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">
          {recordError}
        </p>
      )}
      <CommunicationBoard
        key={patientId}
        continuityKey={`pro/${patientId}`}
        speech={speech}
        onSelect={handleSelect}
        onPlayback={handlePlayback}
        onSavePhrase={!offlineSnapshot ? async (text) => {
          if (!text.trim() || text.length > 150 || board.settings.quickPhrases.length >= 24) throw Error("limit");
          await saveBoardSettings(
            patientId,
            {
              ...board.settings,
              quickPhrases: [...board.settings.quickPhrases, { id: crypto.randomUUID(), label: text.slice(0, 80), text }],
            },
            board.settingsVersion,
          );
          onBoardChanged();
        } : undefined}
        catalog={catalog}
        settings={board.settings}
        voiceURI={voiceURI}
        rate={rate}
        largeCards={false}
      />
    </section>
  );
}

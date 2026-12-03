import { useId, useState } from "react";
import { browserVoiceURI, compareBrowserVoices, parseBrowserVoiceURI } from "../lib/browserVoices";
import { DEFAULT_LOCAL_NEURAL_VOICE, LOCAL_NEURAL_VOICES } from "../lib/localNeuralVoices";
import { LOCAL_SPEECH_VOICE, type SpeechVoice } from "../lib/speechEngine";

export function VoicePicker({ value, onChange, browserVoices = [] }: {
  value: string; onChange: (value: string) => void; browserVoices?: readonly SpeechVoice[];
}) {
  const id = useId();
  const onlineSelected = parseBrowserVoiceURI(value)?.allowOnline === true;
  const [showOnline, setShowOnline] = useState(onlineSelected);
  const available = browserVoices.filter(voice => /^pt[-_]BR$/i.test(voice.lang)).sort(compareBrowserVoices);
  const visible = available.filter(voice => voice.localService === true || showOnline || onlineSelected);
  const selectionMissing = Boolean(parseBrowserVoiceURI(value)) && !visible.some(voice => browserVoiceURI(voice) === value);

  return <div className="space-y-3">
    <label className="block text-sm font-medium" htmlFor={id}>Voz da prancha</label>
    <select id={id} className="input-field" value={value || DEFAULT_LOCAL_NEURAL_VOICE} onChange={event => onChange(event.target.value)}
      aria-describedby={id + "-privacy"}>
      <optgroup label="Vozes neurais no dispositivo">
        {LOCAL_NEURAL_VOICES.map(voice => <option key={voice.voiceURI} value={voice.voiceURI}>{voice.name}</option>)}
      </optgroup>
      <optgroup label="Gravações para vocabulário incluído">
        <option value="pt-BR-FranciscaNeural">Francisca</option>
        <option value="pt-BR-AntonioNeural">Antônio</option>
      </optgroup>
      <option value={LOCAL_SPEECH_VOICE}>Voz local do dispositivo (pt-BR)</option>
      {visible.length > 0 && <optgroup label="Vozes do navegador (pt-BR)">
        {visible.map(voice => <option key={browserVoiceURI(voice)} value={browserVoiceURI(voice)}>
          {voice.name} ({voice.localService === true ? "local" : "online — serviço do fabricante"})
        </option>)}
      </optgroup>}
      {selectionMissing && <option value={value}>Voz do navegador indisponível — usar Faber</option>}
    </select>
    <label className="flex min-h-12 items-start gap-2 text-sm font-medium">
      <input type="checkbox" className="mt-1 size-5 accent-brand-600" checked={showOnline || onlineSelected} onChange={event => {
        setShowOnline(event.target.checked);
        if (!event.target.checked && onlineSelected) onChange(DEFAULT_LOCAL_NEURAL_VOICE);
      }} />
      Permitir escolher vozes online do navegador
    </label>
    <p id={id + "-privacy"} className="text-sm leading-6 text-stone-600">
      Faber, Cadu e Jeff processam a fala neste dispositivo. Ao autorizar e escolher uma voz online,
      o texto poderá ser enviado pelo navegador ao serviço do fabricante. A escolha fica salva nesta prancha.
      Em caso de falha, a leitura volta para Faber.
    </p>
    {(showOnline || onlineSelected) && !available.some(voice => voice.localService !== true) &&
      <p role="status" className="text-sm text-stone-600">Este navegador não informou vozes online em português do Brasil.</p>}
  </div>;
}

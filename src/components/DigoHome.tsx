import { ArrowRight, MessageCircle, Sparkles, Star, Settings2, Activity, Users } from "lucide-react";
import welcomeMascot from "../assets/digo/mascote-boas-vindas.png";

export function DigoHome({
  name,
  onBoard,
  onQuickPhrases,
  onFavorites,
  onCustomize, onEvolution, onConnections,
}: {
  name: string;
  onBoard: () => void;
  onQuickPhrases: () => void;
  onFavorites: () => void;
  onCustomize?: () => void;
  onEvolution?: () => void;
  onConnections?: () => void;
}) {
  const firstName = name.trim().split(/\s+/)[0] || "por aqui";
  return (
    <section className="digo-home" aria-labelledby="digo-home-title">
      <div className="digo-home-hero">
        <span className="digo-home-leaf digo-home-leaf-sky" aria-hidden="true" />
        <span className="digo-home-leaf digo-home-leaf-yellow" aria-hidden="true" />
        <div className="digo-home-copy">
          <p><Sparkles size={16} aria-hidden="true" /> Seu espaço de comunicação</p>
          <h1 id="digo-home-title">Olá, {firstName}!</h1>
          <strong>Do seu jeito, no seu ritmo.</strong>
          <span>Comunique escolhas, necessidades e ideias em um lugar feito para acompanhar você.</span>
        </div>
        <img src={welcomeMascot} alt="Mascote Digo dando boas-vindas" />
      </div>

      <button type="button" aria-label="Abrir comunicação" className="digo-home-board" onClick={onBoard} style={{ backgroundColor: "#172c42", color: "#ffffff", border: "1.5px solid #172c42" }}>
        <span className="digo-home-board-icon"><MessageCircle size={30} aria-hidden="true" /></span>
        <span className="digo-home-board-copy">
          <small>Ação principal</small>
          <strong>Minha prancha</strong>
          <span>Abra os símbolos e diga o que quiser.</span>
        </span>
        <span className="digo-home-board-action">Abrir <ArrowRight size={20} aria-hidden="true" /></span>
      </button>

      <div className="digo-home-shortcuts" aria-label="Atalhos da prancha">
        {[
          {label:'Personalizar minha prancha', action:onCustomize, Icon:Settings2},
          {label:'Minha evolução', action:onEvolution, Icon:Activity},
          {label:'Rede de apoio', action:onConnections, Icon:Users},
        ].filter(item => item.action).map(({label, action, Icon}) => <button key={label} type="button" onClick={action}>
          <span className="digo-home-shortcut-icon digo-home-shortcut-yellow"><Icon size={24} aria-hidden="true" /></span>
          <strong>{label}</strong><ArrowRight size={18} aria-hidden="true" />
        </button>)}
        <button type="button" onClick={onQuickPhrases}>
          <span className="digo-home-shortcut-icon digo-home-shortcut-coral"><MessageCircle size={24} aria-hidden="true" /></span>
          <span><small>Pronto para usar</small><strong>Frases rápidas</strong></span>
          <ArrowRight size={18} aria-hidden="true" />
        </button>
        <button type="button" onClick={onFavorites}>
          <span className="digo-home-shortcut-icon digo-home-shortcut-yellow"><Star size={24} aria-hidden="true" /></span>
          <span><small>Escolhas importantes</small><strong>Meus favoritos</strong></span>
          <ArrowRight size={18} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}

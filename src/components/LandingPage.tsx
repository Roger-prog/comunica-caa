import { useState } from "react";
import { ArrowRight, Heart, MessageCircle, Mic, Sparkles, Volume2 } from "lucide-react";
import { Link } from "react-router-dom";
import { CATALOG_PICTOGRAMS } from "../data/pictograms";
import { PictogramPicture } from "./PictogramPicture";
import logo from "../assets/digo/logo.png";
import mascot from "../assets/digo/mascote.png";
import "../landing.css";

const demoSymbols = ["eu", "querer", "agua", "comer"].flatMap((id) => {
  const item = CATALOG_PICTOGRAMS.find((symbol) => symbol.id === id);
  if (!item) return [];
  const label = id === "querer" ? "Quero" : item.label;
  return [{ ...item, label }];
});

export function LandingPage() {
  const [sentence, setSentence] = useState<string[]>([]);
  function speakSentence() {
    if (!sentence.length || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(sentence.join(" "));
    utterance.lang = "pt-BR";
    const voice = window.speechSynthesis.getVoices().find((item) => /^pt[-_]BR/i.test(item.lang));
    if (voice) utterance.voice = voice;
    window.speechSynthesis.speak(utterance);
  }
  return (
    <div className="landing-page">
      <a className="landing-skip" href="#landing-content">Ir para o conteúdo</a>
      <header className="landing-header">
        <Link to="/" className="landing-logo-link" aria-label="Digo, início">
          <img src={logo} alt="Digo" width="2172" height="724" className="landing-logo" />
        </Link>
        <nav className="landing-nav" aria-label="Navegação principal">
          <a href="#como-funciona">Como funciona</a>
          <a href="#para-quem">Para quem é</a>
          <a href="#recursos">Recursos</a>
        </nav>
        <div className="landing-actions-header">
          <Link className="landing-outline" to="/login">Entrar</Link>
          <Link className="landing-primary" to="/cadastro">Começar agora</Link>
        </div>
      </header>

      <main id="landing-content">
        <section className="landing-hero" id="como-funciona" aria-labelledby="landing-title">
          <div className="landing-copy">
            <p className="landing-kicker"><Sparkles size={16} aria-hidden="true" /> Comunicação feita para você</p>
            <h1 id="landing-title">Toda voz merece <span>ser ouvida.</span></h1>
            <p className="landing-lede">Comunicação aumentativa e alternativa simples e intuitiva.</p>
            <div className="landing-ctas">
              <Link className="landing-primary" to="/cadastro">Criar minha conta <ArrowRight size={19} aria-hidden="true" /></Link>
              <a className="landing-secondary" href="#recursos"><MessageCircle size={18} aria-hidden="true" /> Conhecer a plataforma</a>
            </div>
            <p className="landing-slogan">Do meu jeito, eu digo.</p>
          </div>

          <div className="landing-illustration">
            <span className="landing-bubble landing-bubble-sky" aria-hidden="true" />
            <span className="landing-bubble landing-bubble-lavender" aria-hidden="true" />
            <span className="landing-bubble landing-bubble-yellow" aria-hidden="true" />
            <span className="landing-spark landing-spark-one" aria-hidden="true" />
            <span className="landing-spark landing-spark-two" aria-hidden="true" />
            <img className="landing-mascot" src={mascot} alt="Mascote do Digo" />
            <section className="landing-board" aria-label="Demonstração interativa da prancha">
              <div className="landing-board-header">
                <span><MessageCircle size={18} aria-hidden="true" /> Minha prancha</span>
                <span className="landing-ready"><i aria-hidden="true" /> pronta para dizer</span>
              </div>
              <div className="landing-composer" aria-live="polite" aria-label="Frase montada">
                {sentence.length ? sentence.join(" ") : <span>Toque nos símbolos</span>}
              </div>
              <div className="landing-symbols">
                {demoSymbols.map((item, index) => (
                  <button
                    type="button"
                    key={item.id}
                    className={`landing-symbol landing-symbol-${index}`}
                    onClick={() => setSentence((current) => [...current, item.label])}
                    aria-label={`Adicionar ${item.label} à frase`}
                  >
                    <PictogramPicture item={item} size="small" />
                    <strong>{item.label}</strong>
                  </button>
                ))}
              </div>
              <div className="landing-board-actions">
                <button type="button" className="landing-speak" disabled={!sentence.length} onClick={speakSentence}>
                  <Volume2 size={17} aria-hidden="true" /> Ouvir frase
                </button>
                <button type="button" className="landing-clear" onClick={() => setSentence([])} disabled={!sentence.length}>Limpar</button>
              </div>
            </section>
          </div>
        </section>

        <section className="landing-benefits" id="para-quem" aria-labelledby="benefits-title">
          <p className="landing-benefits-kicker">Você participa, se expressa e faz escolhas</p>
          <h2 id="benefits-title">Comunicar é participar.</h2>
          <div className="landing-benefit-grid" id="recursos">
            <article className="landing-benefit landing-benefit-lavender">
              <div className="landing-benefit-art"><Sparkles size={36} strokeWidth={1.8} aria-hidden="true" /></div>
              <h3>Prancha personalizável</h3>
              <p>Organize símbolos e frases para combinar com cada rotina.</p>
            </article>
            <article className="landing-benefit landing-benefit-sky">
              <div className="landing-benefit-art"><Mic size={36} strokeWidth={1.8} aria-hidden="true" /></div>
              <h3>Voz e autonomia</h3>
              <p>Monte mensagens e encontre novas formas de dizer o que importa.</p>
            </article>
            <article className="landing-benefit landing-benefit-green">
              <div className="landing-benefit-art"><Heart size={36} strokeWidth={1.8} aria-hidden="true" /></div>
              <h3>Acessível para todos</h3>
              <p>Uma experiência clara, acolhedora e confortável em qualquer tela.</p>
            </article>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <Link to="/" aria-label="Digo, início"><img src={logo} alt="Digo" /></Link>
        <nav aria-label="Informações e privacidade">
          <Link to="/sobre">Sobre</Link>
          <Link to="/privacidade">Privacidade</Link>
          <Link to="/creditos">Créditos dos pictogramas</Link>
        </nav>
        <p>Pictogramas Sergio Palao · ARASAAC · CC BY-NC-SA</p>
      </footer>
    </div>
  );
}
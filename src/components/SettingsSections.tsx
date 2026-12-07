import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

const sections = [
  { id: "board", label: "Personalização da prancha" },
  { id: "connections", label: "Perfis, corresponsáveis e profissionais" },
  { id: "privacy", label: "Acessibilidade, histórico e privacidade" },
  { id: "account", label: "Minha conta" },
] as const;

type Section = typeof sections[number]["id"];

export function SettingsSections({
  panels,
  onChange,
  accountOnly = false,
  initialSection,
}: {
  panels: Record<Section, ReactNode>;
  onChange: () => void;
  accountOnly?: boolean;
  initialSection?: string | null;
}) {
  const id = useId();
  const tabs = useRef<Partial<Record<Section, HTMLButtonElement | null>>>({});
  const [active, setActive] = useState<Section>(() => sections.find(section => section.id === initialSection)?.id ?? "board");
  const [visited, setVisited] = useState<Section[]>([active]);

  function select(section: Section) {
    if (section === active) return;
    onChange();
    setActive(section);
    setVisited(current => current.includes(section) ? current : [...current, section]);
  }

  function moveFocus(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next = index;
    switch (event.key) {
      case "ArrowLeft": next = (index + sections.length - 1) % sections.length; break;
      case "ArrowRight": next = (index + 1) % sections.length; break;
      case "Home": next = 0; break;
      case "End": next = sections.length - 1; break;
      default: return;
    }
    event.preventDefault();
    const section = sections[next].id;
    select(section);
    tabs.current[section]?.focus();
  }

  if (accountOnly) return <div className="max-w-3xl">{panels.account}</div>;

  return (
    <div className="max-w-3xl space-y-6">
      <div role="tablist" aria-label="Seções de ajustes" className="flex flex-wrap gap-2">
        {sections.map((section, index) => (
          <button key={section.id} type="button" role="tab" id={`${id}-tab-${section.id}`}
            ref={element => { tabs.current[section.id] = element; }}
            aria-controls={`${id}-panel-${section.id}`} aria-selected={active === section.id}
            tabIndex={active === section.id ? 0 : -1}
            className={active === section.id ? "button-primary" : "button-secondary"}
            onKeyDown={event => moveFocus(event, index)} onClick={() => select(section.id)}>
            {section.label}
          </button>
        ))}
      </div>
      {sections.map(section => (
        <section key={section.id} role="tabpanel" id={`${id}-panel-${section.id}`}
          aria-labelledby={`${id}-tab-${section.id}`} tabIndex={0}
          hidden={active !== section.id} className="space-y-6">
          {(active === section.id || (section.id !== "privacy" && visited.includes(section.id))) && panels[section.id]}
        </section>
      ))}
    </div>
  );
}

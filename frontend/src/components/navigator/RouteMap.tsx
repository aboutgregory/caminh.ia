import { Check, Lock, MapPin, Target } from "lucide-react";
import { KIND_META } from "../../lib/navigator";
import type { LucideIcon } from "lucide-react";
import type { StepKind } from "../../types";

export interface MapStep {
  key: string;
  kind: StepKind;
  title: string;
  weeks: number;
  done?: boolean;
  track?: string | null;
}


interface RouteMapProps {
  steps: MapStep[];
  lockedSteps: number;
  selectedKey: string | null;
  onSelect: (key: string) => void;
  targetTitle: string;
}

/**
 * Mapa da rota: você hoje → etapas → destino. Vertical no celular, horizontal a partir de md.
 * Cada etapa é um botão (teclado e leitor de tela); etapas bloqueadas aparecem como cadeado.
 */
export const RouteMap: React.FC<RouteMapProps> = ({ steps, lockedSteps, selectedKey, onSelect, targetTitle }) => (
  <ol className="relative flex flex-col gap-3 md:flex-row md:flex-wrap md:items-stretch md:gap-y-4">
    <Endpoint icon={MapPin} label="você hoje" caption="suas experiências" />

    {steps.map((step, i) => {
      const meta = KIND_META[step.kind];
      const Icon = step.done ? Check : meta.icon;
      const selected = step.key === selectedKey;
      return (
        <li key={step.key} className="flex md:items-center">
          <Connector done={!!step.done} />
          <button
            type="button"
            onClick={() => onSelect(step.key)}
            aria-pressed={selected}
            aria-label={`etapa ${i + 1}: ${step.title}${step.done ? " (feita)" : ""}`}
            className={[
              "group flex w-full items-center gap-3 rounded-[18px] border p-3 text-left transition-colors md:w-44 md:flex-col md:self-stretch md:text-center",
              "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-accent",
              selected ? "border-ui-accent bg-ui-soft2" : "border-ui-line bg-ui-surface hover:border-ui-line2 hover:bg-ui-soft",
            ].join(" ")}
          >
            <span
              className={[
                "grid h-11 w-11 shrink-0 place-items-center rounded-full",
                step.done ? "bg-ui-accent text-ui-bg" : "bg-ui-lav text-ui-accent",
              ].join(" ")}
              aria-hidden
            >
              <Icon className="h-5 w-5" />
            </span>
            <span className="min-w-0">
              <span className="block text-xs font-semibold text-ui-text3">{step.track ? `trilha: ${step.track}` : meta.label}</span>
              <span className="block text-sm font-bold leading-snug text-ui-text">{step.title}</span>
              {step.weeks > 0 && <span className="font-data block text-xs text-ui-text3">{step.weeks} sem.</span>}
            </span>
          </button>
        </li>
      );
    })}

    {lockedSteps > 0 && (
      <li className="flex md:items-center">
        <Connector done={false} />
        <div className="flex w-full items-center gap-3 rounded-[18px] border border-dashed border-ui-line2 bg-ui-soft p-3 text-ui-text3 md:w-40 md:flex-col md:text-center">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-ui-soft2" aria-hidden>
            <Lock className="h-5 w-5" />
          </span>
          <span className="text-sm font-bold">
            + {lockedSteps} {lockedSteps === 1 ? "etapa" : "etapas"}
          </span>
        </div>
      </li>
    )}

    <li className="flex md:items-center">
      <Connector done={steps.length > 0 && steps.every((s) => s.done) && lockedSteps === 0} />
      <Endpoint icon={Target} label="destino" caption={targetTitle} as="div" />
    </li>
  </ol>
);

const Connector: React.FC<{ done: boolean }> = ({ done }) => (
  <span
    aria-hidden
    className={[
      "mx-[26px] min-h-3 w-0.5 shrink-0 self-stretch md:mx-0 md:h-0.5 md:min-h-0 md:w-6 md:self-center",
      done ? "bg-ui-accent" : "bg-ui-line2",
    ].join(" ")}
  />
);

const Endpoint: React.FC<{ icon: LucideIcon; label: string; caption: string; as?: "li" | "div" }> = ({
  icon: Icon,
  label,
  caption,
  as = "li",
}) => {
  const Tag = as;
  return (
    <Tag className="flex items-center gap-3 rounded-[18px] p-3 md:w-36 md:flex-col md:justify-center md:text-center">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full border-2 border-ui-accent text-ui-accent" aria-hidden>
        <Icon className="h-5 w-5" />
      </span>
      <span>
        <span className="block text-xs font-semibold text-ui-text3">{label}</span>
        <span className="block text-sm font-extrabold leading-snug text-ui-text">{caption}</span>
      </span>
    </Tag>
  );
};

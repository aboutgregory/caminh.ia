import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Lock, X } from "lucide-react";
import type { CareerPath } from "../types";
import { canReadFull, excerpt, PLANS_URL } from "../lib/access";

interface DescriptionDialogProps {
  path: CareerPath | null;
  index: number;
  isLoggedIn: boolean;
  hasActivePlan: boolean;
  onClose: () => void;
  onRequireLogin: (reason: string) => void;
  onOpenMentors: (path: CareerPath) => void;
}

/**
 * Descrição de uma carreira: prévia de 140 caracteres para todos que podem abrir;
 * texto completo só com login + plano Terra Fértil ativo.
 */
export const DescriptionDialog: React.FC<DescriptionDialogProps> = ({
  path,
  index,
  isLoggedIn,
  hasActivePlan,
  onClose,
  onRequireLogin,
  onOpenMentors,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [showPlans, setShowPlans] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);

  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  // o estado volta ao início porque o App remonta o diálogo a cada carreira (key)
  useEffect(() => {
    if (!path) return;
    panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [path]);

  if (!path) return null;

  const preview = excerpt(path.description);
  const full = canReadFull(isLoggedIn, hasActivePlan);

  const askFull = () => {
    if (!isLoggedIn) {
      onRequireLogin("Entre com sua conta para ler a descrição completa.");
      return;
    }
    if (!full) {
      setShowPlans(true);
      return;
    }
    setExpanded(true);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-dark-900/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="desc-titulo"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-[620px] overflow-y-auto rounded-t-[20px] border border-ui-line bg-ui-surface p-6 text-ui-text focus:outline-none sm:rounded-[20px] sm:p-8"
      >
        <div className="flex items-start justify-between gap-4">
          <span className="ui-badge">
            <i aria-hidden />
            carreira {String(index + 1).padStart(2, "0")} · {path.market_trend.toLowerCase()}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="-m-2 grid h-10 w-10 place-items-center rounded-full text-ui-text3 hover:bg-ui-soft2 hover:text-ui-text"
            aria-label="fechar"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        <h2 id="desc-titulo" className="mt-4 text-[clamp(1.5rem,3vw,2rem)] font-extrabold leading-tight tracking-[-0.03em]">
          {path.title}
        </h2>

        {/* texto puro: a descrição vem da API e nunca é renderizada como HTML */}
        <p className="mt-4 whitespace-pre-line text-[15px] leading-relaxed text-ui-text2">
          {expanded ? path.description : preview.text}
        </p>

        {preview.truncated && !expanded && !showPlans && (
          <button
            type="button"
            onClick={askFull}
            className="mt-3 inline-flex min-h-[44px] items-center gap-1.5 text-sm font-extrabold lowercase text-ui-accent underline-offset-4 hover:underline"
          >
            {!full && <Lock className="h-4 w-4" aria-hidden />}+ ver descrição completa
          </button>
        )}

        {showPlans && (
          <div className="mt-5 rounded-[14px] border border-ui-line2 bg-ui-soft p-5" role="status">
            <p className="text-sm font-extrabold lowercase text-ui-text">a descrição completa é para membros terra fértil</p>
            <p className="mt-1.5 text-sm text-ui-text2">
              Qualquer plano libera: comunidade, semente ou grão. Se você já assinou, pode levar alguns minutos para o
              acesso aparecer aqui.
            </p>
            <a href={PLANS_URL} target="_blank" rel="noopener noreferrer" className="ui-btn ui-btn--p ui-btn--sm mt-4">
              conhecer os planos
              <ArrowUpRight className="h-4 w-4" aria-hidden />
            </a>
          </div>
        )}

        {expanded && (
          <div className="mt-6 space-y-5 border-t border-ui-line pt-6">
            {path.key_skills.length > 0 && (
              <div>
                <h3 className="text-sm font-extrabold lowercase">habilidades essenciais</h3>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {path.key_skills.map((s) => (
                    <li key={s} className="rounded-full bg-ui-soft2 px-3 py-1 text-[13px] font-semibold text-ui-text2">
                      {s}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {path.industries.length > 0 && (
              <div>
                <h3 className="text-sm font-extrabold lowercase">indústrias</h3>
                <p className="mt-1.5 text-sm text-ui-text2">{path.industries.join(" · ")}</p>
              </div>
            )}
          </div>
        )}

        <button type="button" onClick={() => onOpenMentors(path)} className="ui-btn ui-btn--p mt-7 w-full">
          encontrar mentor-griot
        </button>
      </div>
    </div>
  );
};

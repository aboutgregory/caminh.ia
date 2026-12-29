import { Eye, Lock, Plus } from "lucide-react";
import type { CareerPath } from "../types";
import { excerpt } from "../lib/access";
import { TERRA_FERTIL_SIGNUP_URL } from "../lib/supabase";

export const FIRST_BATCH = 5;
export const MAX_COMBINATIONS = 9;

interface ResultsSectionProps {
  paths: CareerPath[];
  /** combinações que o backend não enviou por falta de plano semente/grão */
  lockedPaths: number;
  /** quantas combinações estão à mostra: 5 na primeira entrega, 9 depois de "ver outras experiências" */
  visible: number;
  onShowMore: () => void;
  isPremium: boolean;
  isLoggedIn: boolean;
  onRequireLogin: (reason: string) => void;
  onCreateNew: () => void;
  onOpenDescription: (path: CareerPath, index: number) => void;
  onOpenMentors: (path: CareerPath) => void;
  onOpenNavigator: (path: CareerPath) => void;
}

// 3 por linha; a última linha fica centralizada (5 = 3 + 2)
const CARD = "flex w-full flex-col rounded-[20px] p-6 sm:w-[calc(50%-0.5rem)] lg:w-[calc(33.333%-0.667rem)]";

/**
 * Combinações de carreira: as 3 primeiras para todos, as demais (até 9) para semente e grão.
 * O corte é do backend: as combinações bloqueadas chegam só como contagem e viram cartões com cadeado.
 */
export const ResultsSection: React.FC<ResultsSectionProps> = ({
  paths,
  lockedPaths,
  visible,
  onShowMore,
  isPremium,
  isLoggedIn,
  onRequireLogin,
  onCreateNew,
  onOpenDescription,
  onOpenMentors,
  onOpenNavigator,
}) => {
  const total = Math.min(MAX_COMBINATIONS, paths.length + lockedPaths);
  const shown = Math.min(visible, total);
  const lockedShown = Math.max(0, shown - paths.length);

  return (
    <section aria-labelledby="lista-titulo" className="px-4 py-16 md:px-10">
      <div className="mx-auto max-w-[1200px]">
        <h2 id="lista-titulo" className="ui-title text-[clamp(1.7rem,3.4vw,2.4rem)]">
          suas carreiras combinadas
        </h2>

        <ol className="mt-8 flex flex-wrap justify-center gap-4">
          {paths.slice(0, shown).map((path, i) => (
            <li key={path.id} className={`${CARD} border border-ui-line bg-ui-surface`}>
              <span className="font-data text-sm font-extrabold text-ui-accent">{String(i + 1).padStart(2, "0")}</span>
              <h3 className="mt-4 text-xl font-extrabold leading-tight tracking-[-0.02em] text-ui-text">{path.title}</h3>
              {/* texto puro: a descrição vem da API e nunca é renderizada como HTML */}
              <p className="mt-3 text-sm leading-relaxed text-ui-text2">{excerpt(path.description).text}</p>

              <div className="mt-auto flex flex-col gap-2 pt-6">
                <button type="button" onClick={() => onOpenDescription(path, i)} className="ui-btn ui-btn--g ui-btn--sm w-full">
                  ver descrição
                </button>
                <button type="button" onClick={() => onOpenMentors(path)} className="ui-btn ui-btn--g ui-btn--sm w-full">
                  encontrar mentor-griot
                </button>
                <button type="button" onClick={() => onOpenNavigator(path)} className="ui-btn ui-btn--p ui-btn--sm w-full">
                  traçar rota no navegador
                </button>
              </div>
            </li>
          ))}

          {Array.from({ length: lockedShown }, (_, k) => {
            const n = paths.length + k + 1;
            return (
              <li key={`locked-${n}`} className={`${CARD} border border-dashed border-ui-line2 bg-ui-soft`}>
                <span className="font-data text-sm font-extrabold text-ui-text3">{String(n).padStart(2, "0")}</span>
                <span className="mt-4 grid h-11 w-11 place-items-center rounded-full bg-ui-soft2 text-ui-accent" aria-hidden>
                  <Lock className="h-5 w-5" />
                </span>
                <h3 className="mt-4 text-lg font-extrabold leading-tight text-ui-text">combinação para semente e grão</h3>
                <p className="mt-2 text-sm leading-relaxed text-ui-text2">
                  encontramos mais esta carreira para você. ela aparece para quem assina os planos semente ou grão.
                </p>
                <div className="mt-auto pt-6">
                  {isLoggedIn ? (
                    <a href={TERRA_FERTIL_SIGNUP_URL} target="_blank" rel="noopener noreferrer" className="ui-btn ui-btn--p ui-btn--sm w-full">
                      conhecer os planos
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onRequireLogin("Entre com a sua conta Terra Fértil para ver todas as combinações.")}
                      className="ui-btn ui-btn--p ui-btn--sm w-full"
                    >
                      já sou membro
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ol>

        <div className="mt-10 flex flex-col items-center gap-3">
          {shown < total && (
            <button type="button" onClick={onShowMore} className="ui-btn ui-btn--g ui-btn--sm">
              <Eye className="h-4 w-4" aria-hidden />
              <span>ver outras experiências</span>
            </button>
          )}
          <button
            type="button"
            onClick={onCreateNew}
            disabled={!isPremium}
            aria-describedby={isPremium ? undefined : "criar-novas-nota"}
            className="ui-btn ui-btn--p ui-btn--sm disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isPremium ? <Plus className="h-4 w-4" aria-hidden /> : <Lock className="h-4 w-4" aria-hidden />}
            <span>criar novas combinações</span>
          </button>
          {!isPremium && (
            <p id="criar-novas-nota" className="text-center text-xs text-ui-text3">
              criar novas combinações é para os planos semente e grão.
            </p>
          )}
        </div>
      </div>
    </section>
  );
};

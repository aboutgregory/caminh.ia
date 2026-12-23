import type { CareerPath } from "../types";
import { excerpt } from "../lib/access";

interface ResultsSectionProps {
  paths: CareerPath[];
  onOpenDescription: (path: CareerPath, index: number) => void;
  onOpenMentors: (path: CareerPath) => void;
  onOpenNavigator: (path: CareerPath) => void;
}

/** Lista das carreiras combinadas: título, prévia de 140 caracteres (para todos), "ver descrição", "encontrar mentor-griot" e "traçar rota no navegador". */
export const ResultsSection: React.FC<ResultsSectionProps> = ({
  paths,
  onOpenDescription,
  onOpenMentors,
  onOpenNavigator,
}) => (
  <section aria-labelledby="lista-titulo" className="px-4 py-16 md:px-10">
    <div className="mx-auto max-w-[1200px]">
      <h2 id="lista-titulo" className="ui-title text-[clamp(1.7rem,3.4vw,2.4rem)]">
        suas carreiras combinadas
      </h2>

      <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {paths.map((path, i) => {
          return (
            <li key={path.id} className="flex flex-col rounded-[20px] border border-ui-line bg-ui-surface p-6">
              <span className="font-data text-sm font-extrabold text-ui-accent">{String(i + 1).padStart(2, "0")}</span>
              <h3 className="mt-4 text-xl font-extrabold leading-tight tracking-[-0.02em] text-ui-text">{path.title}</h3>
              {/* texto puro: a descrição vem da API e nunca é renderizada como HTML */}
              <p className="mt-3 text-sm leading-relaxed text-ui-text2">{excerpt(path.description).text}</p>

              <div className="mt-auto flex flex-col gap-2 pt-6">
                <button
                  type="button"
                  onClick={() => onOpenDescription(path, i)}
                  className="ui-btn ui-btn--g ui-btn--sm w-full"
                >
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
          );
        })}
      </ol>
    </div>
  </section>
);

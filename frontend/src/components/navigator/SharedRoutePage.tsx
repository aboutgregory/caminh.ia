import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { api } from "../../lib/api";
import { KIND_META } from "../../lib/navigator";
import { RouteMap } from "./RouteMap";
import { RouteTracker } from "./RouteTracker";

/** Página pública só-leitura de uma rota compartilhada (D8): sem notas pessoais, sem e-mail. */
export const SharedRoutePage: React.FC<{ code: string }> = ({ code }) => {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const { data: route, isLoading, isError } = useQuery({
    queryKey: ["navigator-shared", code],
    queryFn: () => api.getSharedRoute(code),
    retry: false,
  });
  const selected = route?.steps.find((s) => s.key === selectedKey) ?? route?.steps[0] ?? null;

  return (
    <section className="px-4 py-16 md:px-10">
      <div className="mx-auto max-w-[1200px] space-y-8">
        {isLoading && (
          <p role="status" className="flex items-center gap-2 text-sm text-ui-text2">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> carregando a rota…
          </p>
        )}
        {isError && (
          <div className="space-y-4">
            <h1 className="ui-title text-[clamp(1.7rem,3.4vw,2.4rem)]">rota não encontrada</h1>
            <p className="text-ui-text2">o link pode ter sido desligado por quem compartilhou.</p>
            <a href={import.meta.env.BASE_URL} className="ui-btn ui-btn--p ui-btn--sm">encontrar meus caminhos</a>
          </div>
        )}
        {route && (
          <>
            <header>
              <p className="text-sm font-semibold text-ui-accent">navegador de carreira · rota compartilhada</p>
              <h1 className="ui-title mt-1 text-[clamp(1.7rem,3.4vw,2.4rem)]">
                rota até {route.target_title.toLowerCase()}
              </h1>
            </header>
            <RouteMap
              steps={route.steps}
              lockedSteps={0}
              selectedKey={selected?.key ?? null}
              onSelect={setSelectedKey}
              targetTitle={route.target_title}
            />
            {selected && (
              <article className="rounded-[20px] border border-ui-line bg-ui-soft p-5" aria-live="polite">
                <p className="text-xs font-semibold text-ui-text3">{selected.track ? `trilha: ${selected.track}` : KIND_META[selected.kind].label}</p>
                <h2 className="mt-1 text-lg font-extrabold text-ui-text">{selected.title}</h2>
                {selected.url ? (
                  <a href={selected.url} target="_blank" rel="noopener noreferrer" className="ui-btn ui-btn--p ui-btn--sm mt-3">
                    {selected.detail}
                  </a>
                ) : (
                  <p className="mt-2 text-sm leading-relaxed text-ui-text2">{selected.detail}</p>
                )}
              </article>
            )}
            <RouteTracker route={route} />
            <a href={import.meta.env.BASE_URL} className="ui-btn ui-btn--p ui-btn--sm">traçar a minha rota</a>
          </>
        )}
      </div>
    </section>
  );
};

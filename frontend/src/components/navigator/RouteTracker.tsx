import type { SavedRoute } from "../../types";

/** Barra de progresso, próximas etapas, tempo restante e nível (1–5, a cada 20%). */
export const RouteTracker: React.FC<{ route: SavedRoute }> = ({ route }) => {
  const remainingWeeks = route.steps.filter((s) => !s.done).reduce((sum, s) => sum + s.weeks, 0);
  return (
    <div className="grid gap-5 rounded-[20px] border border-ui-line bg-ui-surface p-5 sm:grid-cols-[1fr_auto] sm:items-center">
      <div>
        <p className="text-sm font-bold text-ui-text">
          {route.label} · <span className="font-data">{route.done_steps} de {route.total_steps}</span> etapas feitas
        </p>
        <div
          className="mt-3 h-2.5 overflow-hidden rounded-full bg-ui-soft2"
          role="progressbar"
          aria-valuenow={route.progress}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="progresso da rota"
        >
          <div className="h-full rounded-full bg-ui-accent transition-[width] duration-500" style={{ width: `${route.progress}%` }} />
        </div>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-ui-text3">próxima etapa</dt>
            <dd className="font-bold text-ui-text">{route.next_steps[0] ?? "rota concluída"}</dd>
          </div>
          <div>
            <dt className="text-ui-text3">tempo restante estimado</dt>
            <dd className="font-data font-bold text-ui-text">
              {remainingWeeks > 0 ? `${remainingWeeks} semanas (${route.hours_per_week}h por semana)` : "nenhum"}
            </dd>
          </div>
        </dl>
      </div>
      <div className="flex items-center gap-3 sm:flex-col">
        <span className="font-data grid h-16 w-16 place-items-center rounded-full bg-ui-accent text-2xl font-extrabold text-ui-bg">
          {route.level}
        </span>
        <span className="text-sm font-semibold text-ui-text2">nível</span>
      </div>
    </div>
  );
};

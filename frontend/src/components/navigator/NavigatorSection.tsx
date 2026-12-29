import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, ExternalLink, Gauge, Layers, Link2, Loader2, Lock, Save, Zap } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { api, CustomApiError } from "../../lib/api";
import { TERRA_FERTIL_SIGNUP_URL } from "../../lib/supabase";
import type { HoursPerWeek, Membership, Pace, SavedRoute } from "../../types";
import { KIND_META, shareUrl } from "../../lib/navigator";
import { RouteMap, type MapStep } from "./RouteMap";
import { RouteTracker } from "./RouteTracker";

const PREMIUM = new Set(["semente", "grao", "especialista"]);
const PACES: { pace: Pace; label: string; icon: LucideIcon; hint: string }[] = [
  { pace: "rapida", label: "rota rápida", icon: Zap, hint: "só as lacunas que mais pesam" },
  { pace: "equilibrada", label: "rota equilibrada", icon: Gauge, hint: "lacunas, comunidade e cargo ponte" },
  { pace: "profunda", label: "rota profunda", icon: Layers, hint: "todas as lacunas, com mais prática" },
];
const HOURS: HoursPerWeek[] = [5, 10, 20];

interface NavigatorSectionProps {
  /** caminho escolhido na lista; null = abrir só a rota salva */
  target: { slug: string; title: string } | null;
  experiences: string[];
  userId?: string;
  membership: Membership;
  onRequireLogin: (reason: string) => void;
}

export const NavigatorSection: React.FC<NavigatorSectionProps> = ({
  target,
  experiences,
  userId,
  membership,
  onRequireLogin,
}) => {
  const queryClient = useQueryClient();
  const premium = membership.active && !!membership.plan && PREMIUM.has(membership.plan);
  const [hours, setHours] = useState<HoursPerWeek>(10);
  const [pace, setPace] = useState<Pace>("equilibrada");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [evidence, setEvidence] = useState("");
  const [copied, setCopied] = useState(false);

  const savedQuery = useQuery({
    queryKey: ["navigator-me", userId],
    queryFn: () => api.getMyRoute(),
    enabled: !!userId,
  });
  const saved = userId ? (savedQuery.data ?? null) : null;

  const canPlan = !!target && experiences.length >= 3;
  const planQuery = useQuery({
    queryKey: ["navigator-plan", target?.slug, hours, userId, premium, experiences],
    queryFn: () => api.planRoutes({ role_slug: target!.slug, experiences, hours_per_week: hours }),
    enabled: canPlan,
    staleTime: Infinity,
  });

  // a rota salva aparece quando é do mesmo caminho e ritmo (ou quando não há caminho novo escolhido)
  const showingSaved: SavedRoute | null =
    saved && (!target || (saved.target_slug === target.slug && saved.pace === pace && saved.hours_per_week === hours))
      ? saved
      : null;
  // ao carregar a rota salva do mesmo caminho, ritmo e horas passam a ser os dela (uma vez por rota)
  const [syncedFor, setSyncedFor] = useState<string | null>(null);
  const syncKey = saved && (!target || saved.target_slug === target.slug) ? `${saved.target_slug}:${saved.created_at}` : null;
  if (saved && syncKey && syncKey !== syncedFor) {
    setSyncedFor(syncKey);
    setPace(saved.pace);
    setHours(saved.hours_per_week);
  }

  const planned = planQuery.data?.routes.find((r) => r.pace === pace) ?? null;
  const steps: MapStep[] = useMemo(
    () => (showingSaved ? showingSaved.steps : (planned?.steps ?? [])),
    [showingSaved, planned],
  );
  const lockedSteps = showingSaved ? 0 : (planned?.locked_steps ?? 0);
  const targetTitle = showingSaved?.target_title ?? planQuery.data?.target_title ?? target?.title ?? "";
  const selected =
    (showingSaved?.steps ?? planned?.steps ?? []).find((s) => s.key === selectedKey) ??
    (showingSaved?.steps ?? planned?.steps ?? [])[0] ??
    null;

  const savedStep = showingSaved?.steps.find((s) => s.key === selected?.key) ?? null;

  const setSaved = (route: SavedRoute) => queryClient.setQueryData(["navigator-me", userId], route);
  const saveMutation = useMutation({
    mutationFn: () => api.saveRoute({ role_slug: target!.slug, experiences, hours_per_week: hours, pace }),
    onSuccess: setSaved,
  });
  const stepMutation = useMutation({
    mutationFn: (v: { key: string; done: boolean; evidence?: string }) => api.setStep(v.key, v.done, v.evidence),
    onSuccess: (route) => {
      setSaved(route);
      setEvidence("");
    },
  });
  const shareMutation = useMutation({
    mutationFn: (enabled: boolean) => api.setShare(enabled),
    onSuccess: setSaved,
  });

  const handleSave = () => {
    if (!userId) return onRequireLogin("Entre com a sua conta Terra Fértil para salvar a rota e o seu progresso.");
    if (!premium || !target) return;
    saveMutation.mutate();
  };

  const handleShare = async () => {
    if (!showingSaved) return;
    const route = showingSaved.share_code ? showingSaved : await shareMutation.mutateAsync(true);
    if (route.share_code) {
      try {
        await navigator.clipboard.writeText(shareUrl(route.share_code));
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      } catch {
        // sem permissão de área de transferência: o link continua visível abaixo
      }
    }
  };

  const error = (saveMutation.error ?? stepMutation.error ?? shareMutation.error ?? planQuery.error) as
    | CustomApiError
    | Error
    | null;

  if (!target && !saved) return null;

  return (
    <section id="rota-navegador" aria-labelledby="navegador-titulo" className="scroll-mt-20 px-4 py-16 md:px-10">
      <div className="mx-auto max-w-[1200px] space-y-8">
        <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-sm font-semibold text-ui-accent">navegador de carreira</p>
            <h2 id="navegador-titulo" className="ui-title mt-1 text-[clamp(1.7rem,3.4vw,2.4rem)]">
              sugestão de rota até {targetTitle.toLowerCase() || "o caminho escolhido"}
            </h2>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <button
              type="button"
              onClick={handleShare}
              disabled={!showingSaved || shareMutation.isPending}
              title={showingSaved ? undefined : "salve a rota para poder compartilhar"}
              className="ui-btn ui-btn--g ui-btn--sm disabled:cursor-not-allowed disabled:opacity-60"
            >
              {copied ? <Check className="h-4 w-4" aria-hidden /> : <Link2 className="h-4 w-4" aria-hidden />}
              <span>{copied ? "link copiado" : "compartilhar rota"}</span>
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={!!showingSaved || saveMutation.isPending || !target || (!!userId && !premium)}
              className="ui-btn ui-btn--p ui-btn--sm disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saveMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : showingSaved ? (
                <Check className="h-4 w-4" aria-hidden />
              ) : (
                <Save className="h-4 w-4" aria-hidden />
              )}
              <span>{showingSaved ? "progresso salvo" : saved && target ? "trocar para esta rota" : "salvar progresso"}</span>
            </button>
          </div>
        </header>

        {(target || saved) && (
          <div className="grid gap-4 lg:grid-cols-[1fr_auto]">
            <div className="grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="ritmo da rota">
              {PACES.map(({ pace: p, label, icon: Icon, hint }) => {
                const r = planQuery.data?.routes.find((x) => x.pace === p);
                const isSavedPace = saved && saved.pace === p && (!target || saved.target_slug === target.slug);
                const active = p === pace;
                return (
                  <button
                    key={p}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setPace(p)}
                    disabled={!target && !isSavedPace}
                    className={[
                      "rounded-[20px] border p-4 text-left transition-colors disabled:opacity-50",
                      "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-accent",
                      active ? "border-ui-accent bg-ui-soft2" : "border-ui-line bg-ui-surface hover:bg-ui-soft",
                    ].join(" ")}
                  >
                    <span className="flex items-center gap-2 font-extrabold text-ui-text">
                      <Icon className="h-4 w-4 text-ui-accent" aria-hidden /> {label}
                      {isSavedPace && <span className="ui-badge ml-auto">salva</span>}
                    </span>
                    <span className="mt-1 block text-xs text-ui-text3">{hint}</span>
                    {r && (
                      <span className="font-data mt-2 block text-sm font-bold text-ui-text2">
                        ~{r.months} {r.months === 1 ? "mês" : "meses"} · {r.total_steps} etapas
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <fieldset className="rounded-[20px] border border-ui-line bg-ui-surface p-4">
              <legend className="sr-only">horas por semana</legend>
              <span className="text-xs font-semibold text-ui-text3">horas por semana</span>
              <div className="mt-2 flex gap-2">
                {HOURS.map((h) => (
                  <button
                    key={h}
                    type="button"
                    aria-pressed={h === hours}
                    onClick={() => setHours(h)}
                    disabled={!target}
                    className={[
                      "font-data min-h-11 min-w-11 rounded-full border px-3 text-sm font-bold transition-colors disabled:opacity-50",
                      h === hours ? "border-ui-accent bg-ui-accent text-ui-bg" : "border-ui-line2 text-ui-text2 hover:bg-ui-soft",
                    ].join(" ")}
                  >
                    {h}h
                  </button>
                ))}
              </div>
            </fieldset>
          </div>
        )}

        {planQuery.isLoading && !showingSaved ? (
          <p className="flex items-center gap-2 text-sm text-ui-text2" role="status">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> traçando a rota…
          </p>
        ) : (
          steps.length > 0 && (
            <div className="space-y-6">
              {planQuery.data && !showingSaved && (
                <SkillsSummary met={planQuery.data.met_skills} gaps={planQuery.data.gap_skills} />
              )}
              <RouteMap
                steps={steps}
                lockedSteps={lockedSteps}
                selectedKey={selected?.key ?? null}
                onSelect={setSelectedKey}
                targetTitle={targetTitle}
              />

              {selected && (
                <article className="rounded-[20px] border border-ui-line bg-ui-soft p-5" aria-live="polite">
                  <p className="text-xs font-semibold text-ui-text3">{selected.track ? `trilha: ${selected.track}` : KIND_META[selected.kind].label}</p>
                  <h3 className="mt-1 text-lg font-extrabold text-ui-text">{selected.title}</h3>
                  {selected.url ? (
                    <a
                      href={selected.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ui-btn ui-btn--p ui-btn--sm mt-3"
                    >
                      <span>{selected.detail}</span>
                      <ExternalLink className="h-4 w-4" aria-hidden />
                    </a>
                  ) : (
                    <p className="mt-2 text-sm leading-relaxed text-ui-text2">{selected.detail}</p>
                  )}
                  {selected.skills.filter(Boolean).length > 0 && (
                    <p className="mt-2 text-sm text-ui-text2">
                      habilidades: <span className="font-semibold text-ui-text">{selected.skills.filter(Boolean).join(", ")}</span>
                    </p>
                  )}
                  {savedStep && premium && (
                    <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
                      {!savedStep.done && (
                        <input
                          type="text"
                          value={evidence}
                          onChange={(e) => setEvidence(e.target.value.slice(0, 280))}
                          placeholder="o que você fez? (opcional)"
                          aria-label="nota sobre a etapa (opcional)"
                          className="ui-field flex-1"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          stepMutation.mutate({ key: savedStep.key, done: !savedStep.done, evidence: evidence.trim() || undefined })
                        }
                        disabled={stepMutation.isPending}
                        className={`ui-btn ui-btn--sm ${savedStep.done ? "ui-btn--g" : "ui-btn--p"}`}
                      >
                        {stepMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Check className="h-4 w-4" aria-hidden />}
                        <span>{savedStep.done ? "desmarcar" : "marcar como feita"}</span>
                      </button>
                    </div>
                  )}
                  {savedStep?.evidence && (
                    <p className="mt-3 text-sm italic text-ui-text2">sua nota: {savedStep.evidence}</p>
                  )}
                </article>
              )}

              {showingSaved && <RouteTracker route={showingSaved} />}

              {showingSaved?.share_code && (
                <div className="flex flex-col gap-2 rounded-[20px] border border-ui-line bg-ui-surface p-4 text-sm sm:flex-row sm:items-center">
                  <span className="text-ui-text2">link público da rota (sem suas notas):</span>
                  <code className="min-w-0 flex-1 truncate font-data text-ui-text">{shareUrl(showingSaved.share_code)}</code>
                  <button type="button" onClick={handleShare} className="ui-btn ui-btn--g ui-btn--sm">
                    <Copy className="h-4 w-4" aria-hidden /> <span>copiar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => shareMutation.mutate(false)}
                    className="ui-btn ui-btn--g ui-btn--sm"
                  >
                    desligar link
                  </button>
                </div>
              )}
            </div>
          )
        )}

        {!premium && (lockedSteps > 0 || !!userId) && target && (
          <div className="flex flex-col gap-3 rounded-[20px] border border-ui-line bg-ui-soft p-5 sm:flex-row sm:items-center">
            <Lock className="h-5 w-5 shrink-0 text-ui-accent" aria-hidden />
            <p className="flex-1 text-sm text-ui-text2">
              a rota completa, o progresso salvo e o link para compartilhar são dos planos{" "}
              <strong className="text-ui-text">semente e grão</strong> da terra fértil.
            </p>
            {userId ? (
              <a href={TERRA_FERTIL_SIGNUP_URL} target="_blank" rel="noopener noreferrer" className="ui-btn ui-btn--p ui-btn--sm">
                conhecer os planos
              </a>
            ) : (
              <button
                type="button"
                onClick={() => onRequireLogin("Entre com a sua conta Terra Fértil para ver a rota completa.")}
                className="ui-btn ui-btn--p ui-btn--sm"
              >
                já sou membro
              </button>
            )}
          </div>
        )}

        {error && (
          <p role="alert" className="text-sm font-semibold text-danger">
            {error.message}
          </p>
        )}
      </div>
    </section>
  );
};

const SkillsSummary: React.FC<{ met: string[]; gaps: string[] }> = ({ met, gaps }) => (
  <div className="grid gap-4 sm:grid-cols-2">
    <div>
      <p className="text-xs font-semibold text-ui-text3">você já tem</p>
      <ul className="mt-2 flex flex-wrap gap-2">
        {met.length ? met.map((s) => <li key={s} className="ui-badge">{s}</li>) : <li className="text-sm text-ui-text3">nada ainda: tudo bem, a rota começa do zero</li>}
      </ul>
    </div>
    <div>
      <p className="text-xs font-semibold text-ui-text3">a rota desenvolve</p>
      <ul className="mt-2 flex flex-wrap gap-2">
        {gaps.length ? gaps.map((s) => <li key={s} className="rounded-full border border-dashed border-ui-line2 px-3 py-1 text-xs font-semibold lowercase text-ui-text2">{s}</li>) : <li className="text-sm text-ui-text3">nenhuma lacuna: hora de buscar a oportunidade</li>}
      </ul>
    </div>
  </div>
);

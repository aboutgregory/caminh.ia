import { useState, useEffect, useRef } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Navbar } from "./components/Navbar";
import { HowItWorks } from "./components/HowItWorks";
import { SiteFooter } from "./components/layout/SiteFooter";
import { useTheme } from "./hooks/useTheme";
import { HeroSection } from "./components/HeroSection";
import { CareerMapVisualization } from "./components/CareerMapVisualization";
import { FIRST_BATCH, MAX_COMBINATIONS, ResultsSection } from "./components/ResultsSection";
import { DescriptionDialog } from "./components/DescriptionDialog";
import { MentorForm } from "./components/MentorForm";
import { AuthModal } from "./components/AuthModal";
import { AccountModal } from "./components/AccountModal";
import { ConsentBanner, loadConsent, type ConsentDecision } from "./components/ConsentBanner";
import { useRecommendations } from "./hooks/useRecommendations";
import { useTrackEvent } from "./hooks/useTrackEvent";
import { useMembership } from "./hooks/useMembership";
import { NavigatorSection } from "./components/navigator/NavigatorSection";
import { SharedRoutePage } from "./components/navigator/SharedRoutePage";
import { supabase } from "./lib/supabase";
import { askTallyForm, tallyAlreadySent } from "./lib/tally";
import type { CareerPath, RecommendationResponse } from "./types";
import { AlertCircle } from "lucide-react";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

function MainApp() {
  const { theme, setTheme } = useTheme();
  const [user, setUser] = useState<{ email?: string | null; id?: string } | null>(null);
  // LGPD: null = ainda não decidiu → nada é enviado até a pessoa responder ao banner
  const [consent, setConsent] = useState<ConsentDecision>(loadConsent);
  const [consentAttention, setConsentAttention] = useState(0);
  const [recommendations, setRecommendations] = useState<RecommendationResponse | null>(null);
  const [submittedExperiences, setSubmittedExperiences] = useState<string[]>([]);
  const [description, setDescription] = useState<{ path: CareerPath; index: number } | null>(null);
  const [mentorPath, setMentorPath] = useState<CareerPath | null>(null);
  const [visibleCount, setVisibleCount] = useState(FIRST_BATCH);
  const [navigatorTarget, setNavigatorTarget] = useState<{ slug: string; title: string } | null>(null);
  // link público de rota: /caminho/rota/<código>
  const sharedCode = window.location.pathname.match(/\/rota\/([A-Za-z0-9_-]{16,32})\/?$/)?.[1] ?? null;
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const [authReason, setAuthReason] = useState<string | undefined>();

  const mapRef = useRef<HTMLDivElement>(null);
  const { track } = useTrackEvent();
  const { mutate: fetchRecommendations, isPending, error } = useRecommendations();
  const { membership } = useMembership(user?.id);
  const isPremium = membership.active && (membership.plan === "semente" || membership.plan === "grao" || membership.plan === "especialista");

  const requireLogin = (reason: string) => {
    setAuthReason(reason);
    setIsAuthOpen(true);
  };

  const handleOpenNavigator = (path: CareerPath) => {
    setNavigatorTarget({ slug: path.role_slug, title: path.title });
    setTimeout(() => document.getElementById("rota-navegador")?.scrollIntoView({ behavior: "smooth" }), 150);
  };

  const handleOpenMentors = (path: CareerPath) => {
    setDescription(null);
    if (!user) {
      requireLogin("É necessário entrar para encontrar um mentor-griot desta área.");
    } else {
      setMentorPath(path);
    }
  };

  // a prévia de 140 caracteres é aberta a todos; o texto completo pede login + plano (no diálogo)
  const handleOpenDescription = (path: CareerPath, index: number) => {
    setDescription({ path, index });
    track({
      event_type: "career_expanded",
      request_id: recommendations?.request_id,
      role_id: path.id,
    });
  };

  // Monitora sessão Supabase
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        setUser({ email: session.user.email, id: session.user.id });
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        setUser({ email: session.user.email, id: session.user.id });
      } else {
        setUser(null);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const [lastRisk, setLastRisk] = useState(0.5);
  const [formNotice, setFormNotice] = useState(false);
  const [formOpen, setFormOpen] = useState(false);

  const runRecommendations = (experiences: string[], riskTolerance: number, scroll: boolean) => {
    setSubmittedExperiences(experiences);
    setLastRisk(riskTolerance);
    fetchRecommendations(
      {
        experiences,
        risk_tolerance: riskTolerance,
        consent_data: consent ?? false,
      },
      {
        onSuccess: (data) => {
          setRecommendations(data);
          setVisibleCount((n) => (scroll ? FIRST_BATCH : Math.max(n, FIRST_BATCH)));
          // Registra visualização de recomendação (RN-10)
          track({
            event_type: "recommendation_viewed",
            request_id: data.request_id,
          });

          // PRD §6.3: scroll suave para o mapa
          if (scroll) {
            setTimeout(() => {
              mapRef.current?.scrollIntoView({ behavior: "smooth" });
            }, 150);
          }
        },
      }
    );
  };

  const handleGenerate = async (experiences: string[], riskTolerance: number) => {
    if (consent === null) {
      setConsentAttention((n) => n + 1); // banner pisca e recebe o foco
      return;
    }
    // sem login: cadastro no formulário (Tally) antes de gerar as combinações (Gregory, 29/12/2026)
    if (!user && !tallyAlreadySent()) {
      setFormNotice(false);
      setFormOpen(true);
      const result = await askTallyForm();
      setFormOpen(false);
      if (result === "closed") {
        setFormNotice(true);
        return;
      }
      // "unavailable" (bloqueador, rede): não trava a pessoa, segue para as combinações
    }
    setFormNotice(false);
    runRecommendations(experiences, riskTolerance, true);
  };

  // quem entra (ou já estava logado) com semente/grão e ainda vê combinações travadas:
  // refaz a busca com a sessão para abrir todas (Gregory, 29/12/2026)
  const unlockKey = isPremium && recommendations && recommendations.locked_paths > 0 ? recommendations.request_id : null;
  const unlockedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!unlockKey || unlockedFor.current === unlockKey) return;
    unlockedFor.current = unlockKey;
    runRecommendations(submittedExperiences, lastRisk, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dispara só quando muda a combinação travada
  }, [unlockKey]);

  const handleReset = () => {
    setRecommendations(null);
    setNavigatorTarget(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="min-h-screen flex flex-col bg-ui-bg text-ui-text">
      <Navbar
        userEmail={user?.email}
        onOpenAuth={() => {
          setAuthReason(undefined);
          setIsAuthOpen(true);
        }}
        onOpenAccount={() => setIsAccountOpen(true)}
        onReset={handleReset}
        theme={theme}
        onThemeChange={setTheme}
      />

      {sharedCode ? (
        <main className="flex-1">
          <SharedRoutePage code={sharedCode} />
        </main>
      ) : (
      <main className="flex-1">
        <HeroSection onSubmit={handleGenerate} isLoading={isPending || formOpen} />

        {formNotice && (
          <div className="max-w-3xl mx-auto px-4 mb-8">
            <div role="status" className="p-4 rounded-[20px] bg-ui-soft border border-ui-line2 text-ui-text text-sm flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-ui-accent shrink-0 mt-0.5" aria-hidden />
              <span>
                para ver suas combinações, preencha o cadastro rápido que abre ao clicar em "encontrar meus caminhos".
                se já é membro da terra fértil, use "já sou membro" no topo e pule esta etapa.
              </span>
            </div>
          </div>
        )}

        {error && (
          <div className="max-w-3xl mx-auto px-4 mb-8">
            <div role="alert" className="p-4 rounded-[20px] bg-ui-surface border border-danger/50 text-ui-text text-sm flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-danger shrink-0 mt-0.5" aria-hidden />
              <div className="space-y-1">
                <span className="font-semibold block">{error.message}</span>
                {error.correlationId && (
                  <span className="text-xs font-data text-ui-text3 block">
                    ID da transação: {error.correlationId}
                  </span>
                )}
                {error.retryAfter && (
                  <span className="text-xs font-data text-warning block">
                    Limite de requisições excedido. Tente novamente em {error.retryAfter} segundos.
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        {recommendations && (
          <div ref={mapRef} className="scroll-mt-20 space-y-16 border-t border-ui-line py-16">
            <CareerMapVisualization
              paths={recommendations.paths.slice(0, visibleCount)}
              isLoggedIn={!!user}
              theme={theme}
              onOpenDescription={handleOpenDescription}
            />

            <ResultsSection
              paths={recommendations.paths}
              lockedPaths={recommendations.locked_paths ?? 0}
              visible={visibleCount}
              onShowMore={() => setVisibleCount(MAX_COMBINATIONS)}
              isPremium={isPremium}
              isLoggedIn={!!user}
              onRequireLogin={requireLogin}
              onCreateNew={handleReset}
              onOpenDescription={handleOpenDescription}
              onOpenMentors={handleOpenMentors}
              onOpenNavigator={handleOpenNavigator}
            />
          </div>
        )}
        {(navigatorTarget || user) && (
          <div className="border-t border-ui-line">
            <NavigatorSection
              target={navigatorTarget}
              experiences={submittedExperiences}
              userId={user?.id}
              membership={membership}
              onRequireLogin={requireLogin}
            />
          </div>
        )}
        <HowItWorks />
      </main>
      )}

      <SiteFooter theme={theme} onThemeChange={setTheme} />

      <DescriptionDialog
        key={description?.path.id ?? "none"}
        path={description?.path ?? null}
        index={description?.index ?? 0}
        isLoggedIn={!!user}
        hasActivePlan={membership.active}
        onClose={() => setDescription(null)}
        onRequireLogin={requireLogin}
        onOpenMentors={handleOpenMentors}
      />

      {/* Formulário de mentoria, login, conta e banner LGPD ainda no visual escuro; migram nas próximas telas */}
      <div data-theme="dark" className="text-ink">
      <MentorForm
        path={mentorPath}
        experiences={submittedExperiences}
        isAuthenticated={!!user}
        onRequireAuth={() => requireLogin("É necessário entrar para ver e solicitar mentoria.")}
        onClose={() => setMentorPath(null)}
      />

      <AuthModal
        isOpen={isAuthOpen}
        onClose={() => setIsAuthOpen(false)}
        reasonMessage={authReason}
      />

      <AccountModal
        isOpen={isAccountOpen}
        onClose={() => setIsAccountOpen(false)}
        userEmail={user?.email}
        onLoggedOut={() => setUser(null)}
      />

      {/* Banner de Consentimento LGPD Obrigatório */}
      <ConsentBanner decision={consent} onDecide={setConsent} attentionSignal={consentAttention} />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <MainApp />
    </QueryClientProvider>
  );
}

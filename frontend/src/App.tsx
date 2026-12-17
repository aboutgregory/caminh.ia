import { useState, useEffect, useRef } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Navbar } from "./components/Navbar";
import { HowItWorks } from "./components/HowItWorks";
import { SiteFooter } from "./components/layout/SiteFooter";
import { useTheme } from "./hooks/useTheme";
import { HeroSection } from "./components/HeroSection";
import { CareerMapVisualization } from "./components/CareerMapVisualization";
import { ResultsSection } from "./components/ResultsSection";
import { DescriptionDialog } from "./components/DescriptionDialog";
import { MentorForm } from "./components/MentorForm";
import { AuthModal } from "./components/AuthModal";
import { AccountModal } from "./components/AccountModal";
import { ConsentBanner, loadConsent, type ConsentDecision } from "./components/ConsentBanner";
import { useRecommendations } from "./hooks/useRecommendations";
import { useTrackEvent } from "./hooks/useTrackEvent";
import { useMembership } from "./hooks/useMembership";
import { canPreview } from "./lib/access";
import { supabase } from "./lib/supabase";
import { clearDraft, loadKlubsDraft, type KlubsDraft } from "./lib/klubsDraft";
import type { CareerPath, RecommendationResponse } from "./types";
import { AlertCircle, RotateCcw } from "lucide-react";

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
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const [authReason, setAuthReason] = useState<string | undefined>();
  // veio do formulário do Klubs: experiências já preenchidas e o mapa gerado sem novo clique
  const [klubsDraft, setKlubsDraft] = useState<KlubsDraft | null>(null);
  const [klubsDraftError, setKlubsDraftError] = useState<string | null>(null);
  const [pendingKlubsRun, setPendingKlubsRun] = useState(false);
  const [sessionChecked, setSessionChecked] = useState(false);

  const mapRef = useRef<HTMLDivElement>(null);
  const { track } = useTrackEvent();
  const { mutate: fetchRecommendations, isPending, error } = useRecommendations();
  const { membership } = useMembership(user?.id);

  const requireLogin = (reason: string) => {
    setAuthReason(reason);
    setIsAuthOpen(true);
  };

  const handleOpenMentors = (path: CareerPath) => {
    setDescription(null);
    if (!user) {
      requireLogin("É necessário entrar para encontrar um mentor-griot desta área.");
    } else {
      setMentorPath(path);
    }
  };

  // regra da v1: sem login, só as 3 primeiras combinações mostram a prévia da descrição
  const handleOpenDescription = (path: CareerPath, index: number) => {
    if (!canPreview(index, !!user)) {
      requireLogin("Entre com sua conta para ver a descrição das outras combinações.");
      return;
    }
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
      setSessionChecked(true);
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

  // ?r=<id> vindo do Klubs: lê o rascunho uma vez e tira o id da URL
  useEffect(() => {
    let vivo = true;
    loadKlubsDraft().then((r) => {
      if (!vivo || !r) return;
      if ("error" in r) {
        setKlubsDraftError(r.error);
        return;
      }
      setKlubsDraft(r.draft);
      setPendingKlubsRun(true);
    });
    return () => {
      vivo = false;
    };
  }, []);

  // gera o mapa assim que houver consentimento (o banner LGPD continua obrigatório)
  useEffect(() => {
    if (!pendingKlubsRun || !klubsDraft) return;
    if (consent === null) {
      setConsentAttention((n) => n + 1);
      return;
    }
    setPendingKlubsRun(false);
    handleGenerate(klubsDraft.experiences, klubsDraft.riskTolerance);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingKlubsRun, klubsDraft, consent]);

  // quem veio logado do Klubs e ainda não tem sessão aqui: abre o login já com o e-mail do Klubs
  useEffect(() => {
    if (!klubsDraft || !sessionChecked || user) return;
    setAuthReason("Você veio da Terra Fértil. Confirme o seu e-mail para salvar e ver todos os caminhos.");
    setIsAuthOpen(true);
  }, [klubsDraft, sessionChecked, user]);

  const handleGenerate = (experiences: string[], riskTolerance: number) => {
    if (consent === null) {
      setConsentAttention((n) => n + 1); // banner pisca e recebe o foco
      return;
    }
    setSubmittedExperiences(experiences);
    fetchRecommendations(
      {
        experiences,
        risk_tolerance: riskTolerance,
        consent_data: consent,
      },
      {
        onSuccess: (data) => {
          setRecommendations(data);
          // Registra visualização de recomendação (RN-10)
          track({
            event_type: "recommendation_viewed",
            request_id: data.request_id,
          });

          // PRD §6.3: scroll suave para o mapa
          setTimeout(() => {
            mapRef.current?.scrollIntoView({ behavior: "smooth" });
          }, 150);
        },
      }
    );
  };

  const handleReset = () => {
    setRecommendations(null);
    clearDraft();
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

      <main className="flex-1">
        <HeroSection
          key={klubsDraft ? "klubs" : "vazio"}
          onSubmit={handleGenerate}
          isLoading={isPending}
          initialExperiences={klubsDraft?.experiences}
          initialRiskTolerance={klubsDraft?.riskTolerance}
        />

        {klubsDraftError && (
          <div className="max-w-3xl mx-auto px-4 mb-8">
            <div role="alert" className="p-4 rounded-[20px] bg-ui-surface border border-danger/50 text-ui-text text-sm flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-danger shrink-0 mt-0.5" aria-hidden />
              <span className="font-semibold">{klubsDraftError}</span>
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
              paths={recommendations.paths}
              isLoggedIn={!!user}
              theme={theme}
              onOpenDescription={handleOpenDescription}
            />

            <ResultsSection
              paths={recommendations.paths}
              isLoggedIn={!!user}
              onOpenDescription={handleOpenDescription}
              onOpenMentors={handleOpenMentors}
            />

            <div className="text-center">
              <button type="button" onClick={handleReset} className="ui-btn ui-btn--g ui-btn--sm">
                <RotateCcw className="h-4 w-4" aria-hidden />
                <span>combinar outras experiências</span>
              </button>
            </div>
          </div>
        )}
        <HowItWorks />
      </main>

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
        key={klubsDraft?.email ?? "sem-email"}
        initialEmail={klubsDraft?.email ?? undefined}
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

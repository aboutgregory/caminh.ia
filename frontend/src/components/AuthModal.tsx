import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Lock, X } from "lucide-react";
import { requestLoginCode, supabase, TERRA_FERTIL_SIGNUP_URL } from "../lib/supabase";

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  reasonMessage?: string;
  /** e-mail do membro logado no Klubs: só preenche o campo; o acesso continua pelo código */
  initialEmail?: string;
}

/**
 * Login da Terra Fértil, no mesmo formato do Repertório Digital (Gregory, 17/12/2026):
 * e-mail + "já tenho cadastro" + autodeclaração racial + LGPD → código de 6 dígitos no e-mail.
 * O código sai pela edge function `login-code` do Repertório (confere se o e-mail é de membro);
 * nunca por signInWithOtp direto do navegador. A autodeclaração não é guardada: só decide o acesso.
 */
const RACES = [
  { value: "preta", label: "preta" },
  { value: "parda", label: "parda" },
  { value: "indigena", label: "indígena" },
  { value: "branca", label: "branca" },
  { value: "amarela", label: "amarela" },
  { value: "nao_declarar", label: "prefiro não declarar" },
] as const;
type Race = (typeof RACES)[number]["value"];
const ALLOWED: ReadonlySet<Race> = new Set<Race>(["preta", "parda", "indigena"]);

type Step = "form" | "denied" | "notFound" | "code";

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  reasonMessage = "Entre com o e-mail do seu cadastro na Terra Fértil.",
  initialEmail,
}) => {
  const [email, setEmail] = useState(initialEmail ?? "");
  // veio logado do Klubs, então já tem cadastro na Terra Fértil
  const [hasAccount, setHasAccount] = useState(Boolean(initialEmail));
  const [race, setRace] = useState<Race | "">("");
  const [lgpd, setLgpd] = useState(false);
  const [code, setCode] = useState("");
  const [step, setStep] = useState<Step>("form");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);

  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;
    panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen]);

  if (!isOpen) return null;

  const cleanEmail = email.trim().toLowerCase();
  const complete = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) && hasAccount && race !== "" && lgpd;

  const restart = () => {
    setStep("form");
    setCode("");
    setError(null);
  };

  async function sendCode(e: React.FormEvent) {
    e.preventDefault();
    if (!complete || busy) return;
    setError(null);
    setBusy(true);
    if (!ALLOWED.has(race as Race)) {
      // a página "carrega" e então informa: o caminh.ia é para pessoas negras e indígenas
      await new Promise((r) => setTimeout(r, 1400));
      setBusy(false);
      setStep("denied");
      return;
    }
    const result = await requestLoginCode(cleanEmail);
    setBusy(false);
    if (result === "sent") setStep("code");
    else if (result === "not_found") setStep("notFound");
    else setError(result === "wait" ? "Aguarde um minuto antes de pedir um novo código." : "Não conseguimos enviar o código agora. Tente de novo em instantes.");
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.auth.verifyOtp({ email: cleanEmail, token: code.trim(), type: "email" });
    setBusy(false);
    if (err) {
      setError("Código inválido ou expirado. Confira o e-mail e tente de novo.");
      return;
    }
    onSuccess?.();
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-dark-900/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-titulo"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-[480px] overflow-y-auto rounded-t-[20px] border border-ui-line bg-ui-surface p-6 text-ui-text focus:outline-none sm:rounded-[20px] sm:p-8"
      >
        <div className="flex items-start justify-between gap-4">
          <span className="ui-badge">
            <i aria-hidden />
            login terra fértil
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

        <h2 id="auth-titulo" className="mt-4 text-[clamp(1.5rem,3vw,1.9rem)] font-extrabold lowercase leading-tight tracking-[-0.03em]">
          {step === "code" ? "digite o código" : "entre com sua conta"}
        </h2>

        {step === "form" && (
          <form onSubmit={sendCode} className="mt-3" aria-busy={busy}>
            <p className="text-sm text-ui-text2">{reasonMessage}</p>

            <label htmlFor="auth-email" className="mt-6 block text-sm font-extrabold lowercase">
              seu e-mail
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="voce@email.com"
              className="ui-field mt-2 w-full"
              disabled={busy}
            />

            <label className="mt-5 flex min-h-[44px] cursor-pointer items-start gap-3 text-sm text-ui-text2">
              <input
                type="checkbox"
                checked={hasAccount}
                onChange={(e) => setHasAccount(e.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 accent-ui-accent"
                disabled={busy}
              />
              <span>já possuo cadastro na Terra Fértil</span>
            </label>
            {!hasAccount && (
              <p className="-mt-1 ml-8 text-[13px] text-ui-text3">
                ainda não?{" "}
                <a href={TERRA_FERTIL_SIGNUP_URL} target="_blank" rel="noopener noreferrer" className="font-bold text-ui-accent underline-offset-4 hover:underline">
                  faça seu cadastro na Terra Fértil
                </a>
              </p>
            )}

            <fieldset className="mt-5" disabled={busy}>
              <legend className="text-sm font-extrabold lowercase">qual a sua autodeclaração racial?</legend>
              <div className="mt-3 flex flex-wrap gap-2">
                {RACES.map((r) => {
                  const checked = race === r.value;
                  return (
                    <label
                      key={r.value}
                      className={`inline-flex min-h-[40px] cursor-pointer items-center rounded-full border px-4 text-sm font-semibold transition-colors focus-within:ring-2 focus-within:ring-ui-accent ${
                        checked ? "border-ui-accent bg-ui-accent text-ui-bg" : "border-ui-line2 text-ui-text2 hover:border-ui-accent"
                      }`}
                    >
                      <input
                        type="radio"
                        name="auth-raca"
                        value={r.value}
                        checked={checked}
                        onChange={() => setRace(r.value)}
                        className="sr-only"
                      />
                      {r.label}
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <label className="mt-5 flex min-h-[44px] cursor-pointer items-start gap-3 text-sm text-ui-text2">
              <input
                type="checkbox"
                checked={lgpd}
                onChange={(e) => setLgpd(e.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 accent-ui-accent"
                disabled={busy}
              />
              <span>
                li e concordo com o uso dos meus dados para o login, conforme a LGPD. A autodeclaração só decide o
                acesso e não fica guardada.
              </span>
            </label>

            {error && (
              <p role="alert" className="mt-4 rounded-[12px] border border-ui-line2 bg-ui-soft p-3 text-sm text-ui-text">
                {error}
              </p>
            )}

            <button type="submit" disabled={!complete || busy} className="ui-btn ui-btn--p mt-6 w-full">
              {busy ? "verificando…" : "receber código no e-mail"}
              {busy && <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />}
            </button>
          </form>
        )}

        {step === "denied" && (
          <div className="mt-4" role="alert">
            <p className="flex items-center gap-2 text-base font-extrabold lowercase">
              <Lock className="h-4 w-4" aria-hidden />
              não será possível efetuar seu login
            </p>
            <button type="button" onClick={onClose} className="ui-btn ui-btn--g mt-6 w-full">
              fechar
            </button>
          </div>
        )}

        {step === "notFound" && (
          <div className="mt-4" role="alert">
            <p className="text-base font-extrabold lowercase">usuário não encontrado, faça seu cadastro na Terra Fértil</p>
            <p className="mt-2 text-sm text-ui-text2">
              Use o mesmo e-mail do seu cadastro. Depois do cadastro, volte aqui e entre de novo.
            </p>
            <a href={TERRA_FERTIL_SIGNUP_URL} target="_blank" rel="noopener noreferrer" className="ui-btn ui-btn--p mt-6 w-full">
              fazer cadastro na terra fértil
              <ArrowUpRight className="h-4 w-4" aria-hidden />
            </a>
            <button type="button" onClick={restart} className="mt-3 min-h-[44px] w-full text-sm font-bold text-ui-text3 hover:text-ui-text">
              usar outro e-mail
            </button>
          </div>
        )}

        {step === "code" && (
          <form onSubmit={verify} className="mt-3" aria-busy={busy}>
            <p className="rounded-[12px] border border-ui-line2 bg-ui-soft p-3 text-sm text-ui-text" role="status">
              você vai receber o código no e-mail informado: <b className="break-all">{cleanEmail}</b>
            </p>
            <label htmlFor="auth-code" className="mt-5 block text-sm font-extrabold lowercase">
              código de 6 dígitos
            </label>
            <input
              id="auth-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              autoFocus
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 8))}
              placeholder="000000"
              className="ui-field mt-2 w-full text-center font-data text-2xl tracking-[0.4em]"
            />
            {error && (
              <p role="alert" className="mt-4 rounded-[12px] border border-ui-line2 bg-ui-soft p-3 text-sm text-ui-text">
                {error}
              </p>
            )}
            <button type="submit" disabled={busy || code.length < 6} className="ui-btn ui-btn--p mt-6 w-full">
              {busy ? "conferindo…" : "entrar"}
            </button>
            <button type="button" onClick={restart} className="mt-3 min-h-[44px] w-full text-sm font-bold text-ui-text3 hover:text-ui-text">
              usar outro e-mail
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

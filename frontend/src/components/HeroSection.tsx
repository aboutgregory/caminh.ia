import { useId, useState } from "react";
import { ArrowDown, ArrowRight, Plus, X } from "lucide-react";

interface HeroSectionProps {
  onSubmit: (experiences: string[], riskTolerance: number) => void;
  isLoading: boolean;
  /** experiências que vieram do formulário do Klubs (Terra Fértil), já preenchidas */
  initialExperiences?: string[];
  initialRiskTolerance?: number;
}

const MIN_EXPERIENCES = 3;
const MAX_EXPERIENCES = 5;
const MIN_CHARS = 10; // RN-01
const MAX_CHARS = 1500;

const SAMUEL_PRESET = [
  "Emagreci 30 kg em 2019 com reeducação alimentar, treino de força e terapia contínua. Essa jornada me ensinou disciplina corporal, paciência com processos longos e escuta profunda do próprio corpo.",
  "Atuei como Growth Lead em startups B2B e B2C. Estruturei funis de aquisição, automações de marketing, análise de retenção e testes A/B com foco em métricas de ciclo de vida.",
  "Trabalho 100% em home office há mais de 5 anos. Criei rotinas rígidas de foco, gestão de energia, pausas ativas e automações que eliminam tarefas repetitivas.",
];

const PLACEHOLDERS = [
  "ex.: fui professora de matemática por 6 anos e aprendi a explicar o difícil de um jeito simples",
  "ex.: produzi eventos culturais no meu bairro, cuidando de orçamento, equipe e divulgação",
  "ex.: organizo as finanças da família em planilhas e acompanho tudo por gráficos",
  "ex.: corro maratonas e aprendi a planejar treinos de longo prazo",
  "ex.: fui voluntária numa ONG e coordenei 20 pessoas",
];

/** Apetite por caminhos emergentes, em 3 opções no lugar do slider (mesmo valor enviado à API). */
const APPETITES = [
  { value: 0.2, label: "conservador", hint: "cargos consolidados" },
  { value: 0.5, label: "equilibrado", hint: "transição gradual" },
  { value: 0.8, label: "explorador", hint: "cargos de fronteira" },
] as const;

export const HeroSection: React.FC<HeroSectionProps> = ({
  onSubmit,
  isLoading,
  initialExperiences,
  initialRiskTolerance,
}) => {
  const [experiences, setExperiences] = useState<string[]>(() => {
    const vindas = (initialExperiences ?? []).slice(0, MAX_EXPERIENCES);
    return vindas.length >= MIN_EXPERIENCES ? vindas : [...vindas, "", "", ""].slice(0, MIN_EXPERIENCES);
  });
  const [riskTolerance, setRiskTolerance] = useState<number>(initialRiskTolerance ?? 0.5);
  const fieldId = useId();

  const validCount = experiences.filter((e) => e.trim().length >= MIN_CHARS).length;
  const canSubmit = validCount >= MIN_EXPERIENCES && !isLoading;

  const update = (index: number, value: string) =>
    setExperiences((prev) => prev.map((e, i) => (i === index ? value : e)));

  const add = () => setExperiences((prev) => (prev.length < MAX_EXPERIENCES ? [...prev, ""] : prev));

  const remove = (index: number) =>
    setExperiences((prev) => (prev.length > MIN_EXPERIENCES ? prev.filter((_, i) => i !== index) : prev));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    onSubmit(
      experiences.map((exp) => exp.trim()).filter(Boolean),
      riskTolerance,
    );
  };

  return (
    <>
      {/* hero */}
      <section className="relative overflow-hidden bg-[image:var(--grad-soft)] pb-14 pt-12 md:pt-[88px]">
        <div className="mx-auto max-w-[1200px] px-4 text-center md:px-10">
          <span className="ui-badge animate-fadeUp">
            <i aria-hidden />
            piloto em validação com membros bho
          </span>

          <h1 className="ui-title mx-auto mt-[22px] max-w-[14ch] animate-fadeUp text-[clamp(2.6rem,6.6vw,5.6rem)]">
            combine suas experiências. descubra seu próximo <span className="text-ui-accent">caminho.</span>
          </h1>

          <p className="mx-auto mt-[22px] max-w-[56ch] animate-fadeUp text-[clamp(1rem,1.4vw,1.125rem)] text-ui-text2">
            Conte o que você já viveu, no trabalho e fora dele. O caminh.ia cruza suas experiências, mostra caminhos de
            carreira possíveis e os griots que já fizeram cada um.
          </p>

          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <a href="#experiencias" className="ui-btn ui-btn--p">
              começar agora
              <span className="ui-btn__ic" aria-hidden>
                <ArrowDown className="h-4 w-4" />
              </span>
            </a>
            <a href="#como-funciona" className="ui-btn ui-btn--g">
              como funciona
            </a>
          </div>

          <p className="mt-3.5 text-[13px] text-ui-text3">
            grátis para todos · membros terra fértil veem todos os caminhos e o navegador
          </p>
        </div>
      </section>

      {/* formulário de experiências */}
      <section id="experiencias" className="scroll-mt-24 px-4 pb-20 md:px-10">
        <form
          onSubmit={handleSubmit}
          aria-labelledby={`${fieldId}-titulo`}
          className="mx-auto max-w-[880px] rounded-[20px] border border-ui-line bg-ui-surface p-6 shadow-[0_24px_60px_-40px_rgba(58,36,106,0.45)] sm:p-10"
        >
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <span className="ui-badge">
                <i aria-hidden />
                passo 1
              </span>
              <h2 id={`${fieldId}-titulo`} className="ui-title mt-4 text-[clamp(1.7rem,3.4vw,2.4rem)]">
                suas experiências
              </h2>
            </div>
            <span className="font-data text-sm font-bold text-ui-text3" aria-live="polite">
              <b className="text-ui-text">{validCount}</b> de {MIN_EXPERIENCES} obrigatórias
            </span>
          </div>

          <p className="mt-3 max-w-[60ch] text-[15px] text-ui-text2">
            De 3 a 5 experiências, uma por campo. Vale cargo, projeto, curso, esporte, arte, voluntariado ou um momento
            difícil que te ensinou algo. Tudo pesa igual.
          </p>

          <ol className="mt-7 space-y-4">
            {experiences.map((exp, idx) => {
              const id = `${fieldId}-exp-${idx}`;
              const tooShort = exp.length > 0 && exp.trim().length < MIN_CHARS;
              return (
                <li key={idx}>
                  <div className="mb-1.5 flex items-center justify-between gap-3">
                    <label htmlFor={id} className="text-sm font-bold lowercase text-ui-text">
                      experiência {idx + 1}
                      <span className="ml-2 font-semibold text-ui-text3">
                        {idx < MIN_EXPERIENCES ? "obrigatória" : "opcional"}
                      </span>
                    </label>
                    <div className="flex items-center gap-2">
                      <span
                        id={`${id}-cont`}
                        className={`font-data text-xs ${tooShort ? "font-semibold text-warning" : "text-ui-text3"}`}
                      >
                        {tooShort ? `mínimo ${MIN_CHARS} caracteres` : `${exp.length}/${MAX_CHARS}`}
                      </span>
                      {experiences.length > MIN_EXPERIENCES && (
                        <button
                          type="button"
                          onClick={() => remove(idx)}
                          className="grid h-8 w-8 place-items-center rounded-full text-ui-text3 transition-colors hover:bg-ui-soft2 hover:text-ui-text"
                          aria-label={`remover experiência ${idx + 1}`}
                        >
                          <X className="h-4 w-4" aria-hidden />
                        </button>
                      )}
                    </div>
                  </div>
                  <textarea
                    id={id}
                    value={exp}
                    onChange={(e) => update(idx, e.target.value)}
                    placeholder={PLACEHOLDERS[idx]}
                    rows={2}
                    maxLength={MAX_CHARS}
                    aria-describedby={`${id}-cont`}
                    aria-invalid={tooShort || undefined}
                    className="ui-field min-h-[84px] resize-y"
                  />
                </li>
              );
            })}
          </ol>

          {experiences.length < MAX_EXPERIENCES && (
            <button
              type="button"
              onClick={add}
              className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 text-sm font-bold lowercase text-ui-accent transition-colors hover:bg-ui-soft2"
            >
              <Plus className="h-4 w-4" aria-hidden />
              adicionar outra experiência
            </button>
          )}

          <div className="mt-8 border-t border-ui-line pt-7">
          <fieldset>
            <legend className="text-sm font-bold lowercase text-ui-text">qual o seu apetite por caminhos novos?</legend>
            <div className="mt-3 flex flex-wrap gap-2">
              {APPETITES.map((a) => {
                const checked = riskTolerance === a.value;
                return (
                  <label
                    key={a.label}
                    className={`flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-bold lowercase transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ui-accent ${
                      checked
                        ? "border-ui-accent bg-ui-accent text-ui-bg"
                        : "border-ui-line2 text-ui-text2 hover:bg-ui-soft2 hover:text-ui-text"
                    }`}
                  >
                    <input
                      type="radio"
                      name={`${fieldId}-apetite`}
                      value={a.value}
                      checked={checked}
                      onChange={() => setRiskTolerance(a.value)}
                      className="sr-only"
                    />
                    {a.label}
                    <span className={`font-semibold ${checked ? "opacity-80" : "text-ui-text3"}`}>· {a.hint}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
          </div>

          <div className="mt-8 flex flex-col-reverse items-stretch gap-4 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              onClick={() => setExperiences([...SAMUEL_PRESET])}
              className="text-left text-[13px] font-semibold text-ui-text3 underline underline-offset-4 transition-colors hover:text-ui-text"
            >
              testar com um exemplo
            </button>

            <button type="submit" disabled={!canSubmit} className="ui-btn ui-btn--p sm:min-w-[300px]" aria-busy={isLoading}>
              {isLoading ? "combinando suas experiências…" : "encontrar meus caminhos"}
              <span className="ui-btn__ic" aria-hidden>
                {isLoading ? (
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                ) : (
                  <ArrowRight className="h-4 w-4" />
                )}
              </span>
            </button>
          </div>

          {!canSubmit && !isLoading && (
            <p className="mt-3 text-right text-[13px] text-ui-text3">
              preencha pelo menos {MIN_EXPERIENCES} experiências com {MIN_CHARS} caracteres ou mais
            </p>
          )}
        </form>
      </section>
    </>
  );
};

interface Step {
  id?: string;
  n: string;
  title: string;
  text: string;
  tag?: string;
}

const STEPS: Step[] = [
  {
    n: "01",
    title: "suas experiências",
    text: "Você conta de 3 a 5 vivências, profissionais ou pessoais. O que parece desconexo é justamente o que te diferencia.",
  },
  {
    n: "02",
    title: "seus caminhos",
    text: "O caminh.ia combina tudo e mostra de 6 a 21 caminhos de carreira, com relevância no mercado e as habilidades de cada um.",
    tag: "3 grátis · todos para membros",
  },
  {
    id: "griots",
    n: "03",
    title: "griots",
    text: "Para cada caminho, você encontra especialistas validados pela comunidade que já fizeram essa trajetória.",
  },
  {
    id: "navegador",
    n: "04",
    title: "navegador",
    text: "Escolha um caminho e receba o plano: etapas, trilhas, griots e comunidade, com seu progresso salvo no repertório digital.",
    tag: "semente e grão",
  },
];

export const HowItWorks: React.FC = () => (
  <section id="como-funciona" className="scroll-mt-24 border-t border-ui-line bg-ui-soft px-4 py-20 md:px-10 md:py-24">
    <div className="mx-auto max-w-[1200px]">
      <span className="ui-badge">
        <i aria-hidden />
        caminh.ia: como funciona
      </span>
      <h2 className="ui-title mt-4 max-w-[18ch] text-[clamp(2rem,4.6vw,3.4rem)]">
        do que você viveu ao <span className="text-ui-accent">próximo passo.</span>
      </h2>

      <ol className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((s) => (
          <li
            key={s.n}
            id={s.id}
            className="flex scroll-mt-28 flex-col rounded-[20px] border border-ui-line bg-ui-surface p-6"
          >
            <span className="font-data text-sm font-extrabold text-ui-accent">{s.n}</span>
            <h3 className="ui-title mt-6 text-[1.6rem]">{s.title}</h3>
            <p className="mt-3 text-[15px] text-ui-text2">{s.text}</p>
            {s.tag && (
              <span className="mt-auto self-start pt-6">
                <span className="ui-badge">{s.tag}</span>
              </span>
            )}
          </li>
        ))}
      </ol>
    </div>
  </section>
);

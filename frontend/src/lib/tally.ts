/**
 * Formulário de cadastro (Tally) para quem usa o caminh.ia sem login (Gregory, 29/12/2026):
 * ao clicar em "encontrar meus caminhos", o formulário abre por cima da página e as combinações
 * só são geradas depois do envio. Quem já enviou neste navegador não responde de novo.
 *
 * Nada das experiências vai para o Tally: o formulário coleta só o que ele mesmo pergunta.
 */
const FORM_ID = "Arxl50";
const EMBED_SRC = "https://tally.so/widgets/embed.js";
const DONE_KEY = "caminhia_cadastro_tally";

type PopupOptions = {
  layout?: "default" | "modal";
  width?: number;
  autoClose?: number;
  onSubmit?: () => void;
  onClose?: () => void;
};

declare global {
  interface Window {
    Tally?: { openPopup: (formId: string, options?: PopupOptions) => void };
  }
}

let loader: Promise<boolean> | null = null;

function loadTally(): Promise<boolean> {
  if (window.Tally) return Promise.resolve(true);
  loader ??= new Promise<boolean>((resolve) => {
    const script = document.createElement("script");
    script.src = EMBED_SRC;
    script.async = true;
    script.onload = () => resolve(!!window.Tally);
    script.onerror = () => {
      loader = null;
      resolve(false);
    };
    document.head.appendChild(script);
  });
  return loader;
}

export function tallyAlreadySent(): boolean {
  try {
    return localStorage.getItem(DONE_KEY) === "1";
  } catch {
    return false;
  }
}

export type TallyResult = "sent" | "closed" | "unavailable";

/** Abre o formulário em modal na própria página e espera o envio (ou o fechamento). */
export async function askTallyForm(): Promise<TallyResult> {
  if (!(await loadTally()) || !window.Tally) return "unavailable";
  return new Promise<TallyResult>((resolve) => {
    let sent = false;
    window.Tally!.openPopup(FORM_ID, {
      layout: "modal",
      width: 640,
      autoClose: 1200,
      onSubmit: () => {
        sent = true;
        try {
          localStorage.setItem(DONE_KEY, "1");
        } catch {
          /* navegador sem localStorage: pergunta de novo na próxima vez */
        }
        resolve("sent");
      },
      onClose: () => {
        if (!sent) resolve("closed");
      },
    });
  });
}

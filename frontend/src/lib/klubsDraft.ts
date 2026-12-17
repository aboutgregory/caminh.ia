import { supabaseUrl } from "./supabase";

/**
 * Passagem do formulário "suas experiências" do Klubs (Terra Fértil) para o caminh.ia (17/12/2026).
 * O Klubs grava as experiências pela edge function `caminhia` do Repertório e abre
 * /caminho/mapa?r=<id>. Aqui lemos o rascunho UMA vez (o servidor apaga o acesso depois da leitura),
 * tiramos o ?r= da barra de endereço e guardamos uma cópia só nesta aba (sessionStorage), para um
 * recarregar não perder o que a pessoa escreveu. Nenhuma experiência vai na URL.
 */
export interface KlubsDraft {
  experiences: string[];
  riskTolerance: number;
  email: string | null;
}

const KEY = "caminhia-rascunho-klubs";
const RISK: Record<string, number> = { conservador: 0.2, equilibrado: 0.5, explorador: 0.8 };

function cleanUrl() {
  const url = new URL(window.location.href);
  url.searchParams.delete("r");
  const path = url.pathname.replace(/\/mapa\/?$/, "") || "/caminho";
  window.history.replaceState(window.history.state, "", path + url.search + url.hash);
}

export function readCachedDraft(): KlubsDraft | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as KlubsDraft) : null;
  } catch {
    return null;
  }
}

export function clearDraft() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* sem storage */
  }
}

export type DraftResult = { draft: KlubsDraft } | { error: string } | null;

/** null = a página não veio do Klubs. */
export async function loadKlubsDraft(): Promise<DraftResult> {
  const id = new URLSearchParams(window.location.search).get("r");
  if (!id) {
    const cached = readCachedDraft();
    return cached ? { draft: cached } : null;
  }
  cleanUrl();
  if (!/^[0-9a-f]{32}$/.test(id)) return { error: "Este link não é válido. Preencha suas experiências de novo." };
  try {
    // GET simples (sem cabeçalhos extras), então o navegador não precisa de preflight
    const res = await fetch(`${supabaseUrl}/functions/v1/caminhia?r=${id}`);
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !body.ok || !Array.isArray(body.experiencias)) {
      const cached = readCachedDraft();
      if (cached) return { draft: cached };
      return { error: typeof body.erro === "string" ? body.erro : "Não deu para trazer suas experiências. Preencha de novo." };
    }
    const draft: KlubsDraft = {
      experiences: body.experiencias.filter((e: unknown): e is string => typeof e === "string").slice(0, 5),
      riskTolerance: RISK[body.apetite] ?? 0.5,
      email: typeof body.email === "string" ? body.email : null,
    };
    try {
      sessionStorage.setItem(KEY, JSON.stringify(draft));
    } catch {
      /* sem storage: segue só em memória */
    }
    return { draft };
  } catch {
    return { error: "Sem conexão para trazer suas experiências. Confira a internet e preencha de novo." };
  }
}

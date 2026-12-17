/**
 * Regras de acesso da tela 2 (Gregory, 17/12/2026, revisadas às 19h46):
 * - todos, com ou sem login, veem a prévia de 140 caracteres de todas as combinações;
 * - descrição completa: login + plano Terra Fértil ativo (comunidade, semente ou grão).
 *
 * Isto é a regra de interface. O backend precisa aplicar a mesma regra antes de enviar
 * o texto (hoje a API devolve a descrição inteira) — ver PR da integração Terra Fértil.
 */
export const PREVIEW_CHARS = 140;

export const canReadFull = (isLoggedIn: boolean, hasActivePlan: boolean): boolean =>
  isLoggedIn && hasActivePlan;

/** Corta em até `limit` caracteres sem quebrar palavra. */
export function excerpt(text: string, limit = PREVIEW_CHARS): { text: string; truncated: boolean } {
  const clean = text.trim();
  if (clean.length <= limit) return { text: clean, truncated: false };
  const cut = clean.slice(0, limit);
  const lastSpace = cut.lastIndexOf(" ");
  return { text: `${(lastSpace > limit * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[\s,.;:]+$/, "")}…`, truncated: true };
}

export const PLANS_URL = "https://bho.digital/#planos";

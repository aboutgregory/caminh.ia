import { createClient } from "@supabase/supabase-js";

/**
 * Identidade = Terra Fértil (Supabase do Repertório Digital). Em produção o caminh.ia roda em
 * repertorio.bho.digital/caminho, na mesma origem do Repertório: a sessão (chave
 * sb-<projeto>-auth-token no localStorage) é a mesma, então quem entrou no Repertório já entra aqui.
 * URL e chave publicável são públicas por natureza; nenhum segredo vem para o navegador.
 */
const env = import.meta.env;
export const supabaseUrl =
  env.VITE_TF_SUPABASE_URL || env.VITE_SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || "https://dummy-project.supabase.co";
const supabaseAnonKey =
  env.VITE_TF_SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "dummy-anon-key";

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export const TERRA_FERTIL_SIGNUP_URL = "https://terrafertil.bho.digital";

export async function getAuthToken(): Promise<string | null> {
  const { data: { session } } = await supabase.auth.getSession();
  return session?.access_token || null;
}

export type LoginCodeResult = "sent" | "not_found" | "wait" | "error";

/**
 * Pede o código de 6 dígitos pela edge function `login-code` do Repertório: ela confere se o e-mail
 * é de membro da Terra Fértil e só então envia o código (nunca signInWithOtp direto do navegador).
 */
export async function requestLoginCode(email: string): Promise<LoginCodeResult> {
  try {
    const res = await fetch(`${supabaseUrl}/functions/v1/login-code`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: supabaseAnonKey },
      body: JSON.stringify({ email }),
    });
    if (res.ok) return "sent";
    if (res.status === 404) return "not_found";
    if (res.status === 429) return "wait";
    return "error";
  } catch {
    return "error";
  }
}

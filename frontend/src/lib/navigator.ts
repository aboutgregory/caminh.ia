import { BookOpen, Briefcase, Flag, Sparkles, UserRound, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { StepKind } from "../types";

export const KIND_META: Record<StepKind, { label: string; icon: LucideIcon }> = {
  competencia: { label: "competência", icon: Sparkles },
  trilha: { label: "trilha", icon: BookOpen },
  griot: { label: "griot", icon: UserRound },
  comunidade: { label: "comunidade terra fértil", icon: Users },
  oportunidade: { label: "oportunidade", icon: Briefcase },
  marco: { label: "marco", icon: Flag },
};

/** Link público de uma rota compartilhada: /caminho/rota/<código>. */
export function shareUrl(code: string): string {
  return `${window.location.origin}${import.meta.env.BASE_URL}rota/${code}`;
}

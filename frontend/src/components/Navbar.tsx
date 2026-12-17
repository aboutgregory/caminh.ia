import { User } from "lucide-react";
import { BrandLogo } from "./layout/BrandLogo";
import { ThemeToggle } from "./layout/ThemeToggle";
import type { Theme } from "../hooks/useTheme";

interface NavbarProps {
  userEmail?: string | null;
  onOpenAuth: () => void;
  onOpenAccount: () => void;
  onReset: () => void;
  theme: Theme;
  onThemeChange: (theme: Theme) => void;
}

const LINKS = [
  { href: "#como-funciona", label: "como funciona" },
  { href: "#griots", label: "griots" },
  { href: "#navegador", label: "navegador" },
];

export const Navbar: React.FC<NavbarProps> = ({ userEmail, onOpenAuth, onOpenAccount, onReset, theme, onThemeChange }) => {
  return (
    <header
      className="sticky top-0 z-40 w-full border-b border-ui-line bg-ui-glass backdrop-blur-[14px] backdrop-saturate-150"
    >
      <div className="mx-auto grid h-[72px] max-w-[1360px] grid-cols-[1fr_auto] items-center gap-4 px-4 md:grid-cols-[1fr_auto_1fr] md:px-10">
        <button
          type="button"
          onClick={onReset}
          className="flex items-center gap-3 justify-self-start rounded-lg"
          aria-label="caminh.ia, voltar ao início"
        >
          <BrandLogo className="h-8" />
          <span className="h-6 w-px bg-ui-line2" aria-hidden />
          <span className="text-[17px] font-extrabold lowercase tracking-[-0.03em] text-ui-text">
            caminh<span className="text-ui-accent">.ia</span>
          </span>
        </button>

        <nav aria-label="Seções" className="hidden gap-0.5 rounded-full bg-ui-soft p-[5px] md:flex">
          {LINKS.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className="rounded-full px-3 py-2 text-[13.5px] font-semibold text-ui-text2 transition-colors hover:bg-ui-surface hover:text-ui-text"
            >
              {l.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2 justify-self-end sm:gap-2.5">
          <ThemeToggle theme={theme} onThemeChange={onThemeChange} className="hidden sm:inline-flex" />
          {userEmail ? (
            <button type="button" onClick={onOpenAccount} className="ui-btn ui-btn--g ui-btn--sm normal-case">
              <User className="h-4 w-4" aria-hidden />
              <span className="max-w-[160px] truncate">{userEmail}</span>
            </button>
          ) : (
            <>
              <button type="button" onClick={onOpenAuth} className="ui-btn ui-btn--g ui-btn--sm">
                já sou membro
              </button>
              <a href="#experiencias" className="ui-btn ui-btn--p ui-btn--sm hidden sm:inline-flex">
                começar
              </a>
            </>
          )}
        </div>
      </div>
    </header>
  );
};

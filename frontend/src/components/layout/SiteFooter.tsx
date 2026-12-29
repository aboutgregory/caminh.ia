import type { Theme } from "../../hooks/useTheme";
import { BrandLogo } from "./BrandLogo";
import { ThemeToggle } from "./ThemeToggle";

interface SiteFooterProps {
  theme: Theme;
  onThemeChange: (theme: Theme) => void;
}

const YEAR = new Date().getFullYear();

const LINKS = [
  { href: "https://bho.digital/", label: "bho.digital" },
  { href: "https://terrafertil.bho.digital/login", label: "terra fértil" },
  { href: "https://bho.digital/privacidade", label: "termos e privacidade" },
  { href: "https://www.instagram.com/black.hoffice/", label: "instagram" },
];

export const SiteFooter: React.FC<SiteFooterProps> = ({ theme, onThemeChange }) => (
  <footer className="border-t border-ui-line bg-ui-bg px-4 py-14 md:px-10">
    <div className="mx-auto grid max-w-[1200px] gap-10 md:grid-cols-[1.4fr_1fr]">
      <div>
        <BrandLogo className="h-9" />
        <p className="mt-4 max-w-[42ch] text-[15px] text-ui-text2">
          caminh.ia é o assistente de carreira do ecossistema bho, para profissionais e empreendedores negros no Brasil.
        </p>
        <ThemeToggle theme={theme} onThemeChange={onThemeChange} className="mt-5 sm:hidden" />
      </div>

      <nav aria-label="Links da bho">
        <h2 className="text-sm font-extrabold lowercase text-ui-text">bho</h2>
        <ul className="mt-3 space-y-2">
          {LINKS.map((l) => (
            <li key={l.href}>
              <a
                href={l.href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[15px] font-semibold text-ui-text2 transition-colors hover:text-ui-accent"
              >
                {l.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </div>
    <p className="mx-auto mt-12 max-w-[1200px] border-t border-ui-line pt-6 text-xs text-ui-text3">
      bho: black h.office · Black H. Office Conexão e Desenvolvimento LTDA · © {YEAR}
    </p>
  </footer>
);

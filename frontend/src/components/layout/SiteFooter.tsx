import { Moon, Sun } from "lucide-react";
import type { Theme } from "../../hooks/useTheme";
import { BrandLogo } from "./BrandLogo";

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
        <div
          role="group"
          aria-label="Tema da página"
          className="mt-5 inline-flex items-center gap-0.5 rounded-full border border-ui-line bg-ui-soft p-0.5"
        >
          {(
            [
              { value: "light", label: "Tema claro", Icon: Sun },
              { value: "dark", label: "Tema escuro", Icon: Moon },
            ] as const
          ).map(({ value, label, Icon }) => (
            <button
              key={value}
              type="button"
              aria-pressed={theme === value}
              aria-label={label}
              onClick={() => onThemeChange(value)}
              className={`grid h-9 w-9 place-items-center rounded-full transition-colors ${
                theme === value ? "bg-ui-accent text-ui-bg" : "text-ui-text2 hover:text-ui-text"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden />
            </button>
          ))}
        </div>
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

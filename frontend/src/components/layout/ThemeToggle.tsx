import { Moon, Sun } from "lucide-react";
import type { Theme } from "../../hooks/useTheme";

interface ThemeToggleProps {
  theme: Theme;
  onThemeChange: (theme: Theme) => void;
  className?: string;
}

const OPTIONS = [
  { value: "light", label: "Tema claro", Icon: Sun },
  { value: "dark", label: "Tema escuro", Icon: Moon },
] as const;

/** Alternância claro/escuro em pílula, no mesmo desenho da homepage bho.digital. */
export const ThemeToggle: React.FC<ThemeToggleProps> = ({ theme, onThemeChange, className = "" }) => (
  <div
    role="group"
    aria-label="Tema da página"
    className={`inline-flex items-center gap-0.5 rounded-full border border-ui-line bg-ui-soft p-0.5 ${className}`}
  >
    {OPTIONS.map(({ value, label, Icon }) => (
      <button
        key={value}
        type="button"
        aria-pressed={theme === value}
        aria-label={label}
        title={label}
        onClick={() => onThemeChange(value)}
        className={`grid h-9 w-9 place-items-center rounded-full transition-colors ${
          theme === value ? "bg-ui-accent text-ui-bg" : "text-ui-text2 hover:text-ui-text"
        }`}
      >
        <Icon className="h-4 w-4" aria-hidden />
      </button>
    ))}
  </div>
);

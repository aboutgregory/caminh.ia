import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Lock, X } from "lucide-react";
import Topography from "./topography/Topography";
import type { TopographyControl, TopographyPoint } from "./topography/Topography";
import type { CareerPath } from "../types";
import type { Theme } from "../hooks/useTheme";
import { canPreview } from "../lib/access";

interface CareerMapVisualizationProps {
  paths: CareerPath[];
  isLoggedIn: boolean;
  theme: Theme;
  onOpenDescription: (path: CareerPath, index: number) => void;
}

/**
 * Configuração aprovada pelo Gregory (preset Alpenglow, anexo 2 de 17/12/2026).
 * A cor e o modo claro mudam com o tema; o resto é fixo.
 */
const TOPOGRAPHY_PRESET = {
  lineCount: 24,
  lineWidth: 1.2,
  elevation: 2.1,
  foreground: 0.2,
  scale: 0.9,
  detail: 0.51,
  tilt: 24,
  speed: 0.25,
  direction: "forward",
  morph: 0.84,
  glow: 0.6,
  depthOfField: 0.4,
  fog: 0.81,
  brightness: 1,
  glitch: 0,
  mouseRadius: 0.95,
  mouseStrength: 0.6,
  trail: 0.33,
  parallax: 0.8,
  majorLines: true,
  mouseInteraction: true,
  // hover e clique só nos caminhos (pedido do Gregory, 17/12): o relevo solto não reage ao mouse
  pointerEffects: false,
  intro: true,
  hoverEffect: "lift",
  clickEffect: "pulse",
  markers: "none",
} as const;

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

/**
 * Onde cada pico fica na tela (em %), de forma estável (mesma ordem, mesma posição).
 * Cada carreira ganha uma coluna própria (embaralhada) e colunas vizinhas alternam
 * entre faixas de altura (3 no celular, 2 no resto), para os pontos não se sobreporem.
 */
function beaconPositions(count: number, rows: number) {
  const stride = [5, 3, 7, 1].find((k) => gcd(k, count) === 1) ?? 1;
  const bands = rows === 3 ? [22, 42, 62] : [26, 48];
  return Array.from({ length: count }, (_, i) => {
    const slot = (i * stride) % count;
    const x = 8 + ((slot + 0.5) / count) * 84;
    const jitter = ((i * 0.381966 + 0.29) % 1) * (rows === 3 ? 6 : 10);
    const y = bands[slot % bands.length] + jitter;
    return { x, y };
  });
}

const NARROW = "(max-width: 640px)";

function useNarrow() {
  const [narrow, setNarrow] = useState(() => window.matchMedia?.(NARROW).matches ?? false);
  useEffect(() => {
    const media = window.matchMedia?.(NARROW);
    if (!media) return;
    const onChange = () => setNarrow(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);
  return narrow;
}

export const CareerMapVisualization: React.FC<CareerMapVisualizationProps> = ({
  paths,
  isLoggedIn,
  theme,
  onOpenDescription,
}) => {
  const [active, setActive] = useState<number | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const control = useRef<TopographyControl | null>(null);
  const beacons = useRef<(HTMLLIElement | null)[]>([]);
  const narrow = useNarrow();
  const positions = useMemo(() => beaconPositions(paths.length, narrow ? 3 : 2), [paths.length, narrow]);
  const anchors = useMemo(() => positions.map(({ x, y }) => ({ x: x / 100, y: y / 100 })), [positions]);

  // cada caminho fica no topo do seu pico: a topografia projeta o pico e o ponto segue (sem re-render)
  const handleProject = useCallback((points: readonly TopographyPoint[]) => {
    points.forEach((point, i) => {
      const el = beacons.current[i];
      if (!el) return;
      el.style.transform = `translate3d(${point.x}px, ${point.y}px, 0)`;
      el.style.opacity = point.visible ? "1" : "0";
    });
  }, []);

  // hover no caminho = hover no relevo daquele pico; o pico aberto continua erguido
  useEffect(() => {
    control.current?.focus(hovered ?? active);
  }, [hovered, active]);

  useEffect(() => {
    if (active === null) return;
    cardRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setActive(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active]);

  const activePath = active !== null ? paths[active] : null;
  const activePos = active !== null ? positions[active] : null;

  return (
    <section aria-labelledby="mapa-titulo" className="px-4 pt-16 md:px-10">
      <div className="mx-auto max-w-[1200px]">
        <span className="ui-badge">
          <i aria-hidden />
          passo 2 · {paths.length} combinações
        </span>
        <h2 id="mapa-titulo" className="ui-title mt-4 max-w-[16ch] text-[clamp(2rem,4.6vw,3.4rem)]">
          o mapa de caminhos de <span className="text-ui-accent">carreira.</span>
        </h2>
        <p className="mt-4 max-w-[56ch] text-[clamp(1rem,1.4vw,1.125rem)] text-ui-text2">
          Cada ponto que sobe do mapa é uma carreira que combina suas experiências. Toque em um ponto para ver qual é.
        </p>

        <div className="relative mt-10 h-[min(72vh,620px)] min-h-[440px] overflow-hidden rounded-[20px] border border-ui-line bg-ui-soft">
          <Topography
            {...TOPOGRAPHY_PRESET}
            color={theme === "dark" ? "#7b5494" : "#3a246a"}
            lightMode={theme === "light"}
            anchors={anchors}
            onProject={handleProject}
            controlRef={control}
          />

          {/* pontos de carreira: cada um no topo de um pico do relevo */}
          <ol className="pointer-events-none absolute inset-0" aria-label="Carreiras combinadas no mapa">
            {paths.map((path, i) => {
              const open = canPreview(i, isLoggedIn);
              const stem = 14 + Math.max(1, Math.min(5, path.relevance)) * 4;
              const isActive = active === i;
              return (
                <li
                  key={path.id}
                  ref={(el) => {
                    beacons.current[i] = el;
                  }}
                  // escondido até a topografia projetar o pico (primeiro quadro)
                  className="absolute left-0 top-0 opacity-0 transition-opacity duration-300"
                >
                  <span
                    aria-hidden
                    className="absolute left-0 top-0 h-3 w-8 -translate-x-1/2 -translate-y-1/2 rounded-[50%] border border-ui-accent/70 motion-safe:animate-pulse"
                  />
                  <span
                    aria-hidden
                    className="absolute bottom-0 left-0 w-[2px] -translate-x-1/2 bg-gradient-to-t from-ui-accent/30 to-ui-accent"
                    style={{ height: stem }}
                  />
                  <button
                    type="button"
                    onPointerEnter={() => setHovered(i)}
                    onPointerLeave={() => setHovered((h) => (h === i ? null : h))}
                    onFocus={() => setHovered(i)}
                    onBlur={() => setHovered((h) => (h === i ? null : h))}
                    onClick={() => {
                      if (!isActive) control.current?.pulse(i);
                      setActive(isActive ? null : i);
                    }}
                    aria-expanded={isActive}
                    aria-label={`carreira ${i + 1}: ${path.title}${open ? "" : " (entre para ver a descrição)"}`}
                    className={`pointer-events-auto absolute left-0 grid h-11 w-11 -translate-x-1/2 place-items-center rounded-full border-2 font-data text-sm font-extrabold shadow-[0_0_24px_rgba(180,141,218,0.55)] transition-transform hover:scale-110 ${
                      isActive
                        ? "scale-110 border-ui-accent bg-ui-accent text-ui-bg"
                        : "border-ui-accent bg-ui-bg text-ui-accent"
                    } ${open ? "" : "opacity-80"}`}
                    style={{ bottom: stem - 4 }}
                  >
                    {open ? i + 1 : <Lock className="h-4 w-4" aria-hidden />}
                  </button>
                </li>
              );
            })}
          </ol>

          {activePath && activePos && (
            <div
              ref={cardRef}
              role="dialog"
              aria-modal="false"
              aria-labelledby="mapa-card-titulo"
              tabIndex={-1}
              className="absolute z-10 w-[min(300px,calc(100%-24px))] -translate-x-1/2 rounded-[20px] border border-ui-line2 bg-ui-glass p-5 shadow-[0_24px_60px_-30px_rgba(13,7,32,0.8)] backdrop-blur-[14px] focus:outline-none"
              style={{
                // o card acompanha o ponto, mas nunca sai das bordas do mapa
                left: `clamp(min(162px, 50%), ${activePos.x}%, calc(100% - min(162px, 50%)))`,
                top: activePos.y > 60 ? undefined : `${Math.min(activePos.y + 4, 60)}%`,
                bottom: activePos.y > 60 ? `${100 - activePos.y + 20}%` : undefined,
              }}
            >
              <div className="flex items-start justify-between gap-3">
                <span className="font-data text-xs font-extrabold text-ui-accent">
                  carreira {String((active ?? 0) + 1).padStart(2, "0")}
                </span>
                <button
                  type="button"
                  onClick={() => setActive(null)}
                  className="-m-2 grid h-9 w-9 place-items-center rounded-full text-ui-text3 hover:bg-ui-soft2 hover:text-ui-text"
                  aria-label="fechar"
                >
                  <X className="h-4 w-4" aria-hidden />
                </button>
              </div>
              <h3 id="mapa-card-titulo" className="mt-1 text-lg font-extrabold leading-tight text-ui-text">
                {activePath.title}
              </h3>
              <button
                type="button"
                onClick={() => onOpenDescription(activePath, active ?? 0)}
                className="ui-btn ui-btn--p ui-btn--sm mt-4 w-full"
              >
                {canPreview(active ?? 0, isLoggedIn) ? "ver descrição" : "entre para ver a descrição"}
              </button>
            </div>
          )}
        </div>
        <p className="mt-3 text-[13px] text-ui-text3">
          {isLoggedIn
            ? "passe o mouse ou toque em um pico para ver cada carreira"
            : "sem login, você vê a descrição das 3 primeiras · entre para ver as outras"}
        </p>
      </div>
    </section>
  );
};

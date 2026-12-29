import type { CSSProperties, FC, MutableRefObject } from "react";

/** Ponto da tela, normalizado de 0 a 1 em relação ao container. */
export interface TopographyAnchor {
  x: number;
  y: number;
}

/** Topo de um pico projetado na tela, em px relativos ao container. */
export interface TopographyPoint {
  x: number;
  y: number;
  visible: boolean;
}

export interface TopographyControl {
  /** hover virtual: ergue e ilumina o pico `index` (null solta). */
  focus: (index: number | null) => void;
  /** clique virtual: dispara o efeito de clique no pico `index`. */
  pulse: (index: number) => void;
}

export interface TopographyProps {
  color?: string;
  lineCount?: number;
  lineWidth?: number;
  majorLines?: boolean;
  elevation?: number;
  foreground?: number;
  scale?: number;
  detail?: number;
  tilt?: number;
  speed?: number;
  direction?: "forward" | "backward" | "left" | "right";
  morph?: number;
  glow?: number;
  depthOfField?: number;
  fog?: number;
  brightness?: number;
  opacity?: number;
  mouseInteraction?: boolean;
  hoverEffect?: "lift" | "trace" | "light";
  mouseRadius?: number;
  mouseStrength?: number;
  trail?: number;
  parallax?: number;
  clickEffect?: "pulse" | "peak" | "none";
  markers?: "none" | "plus" | "dots";
  glitch?: number;
  intro?: boolean;
  lightMode?: boolean;
  dpr?: number;
  /** até 12 picos fixos na tela; o relevo flui, os picos ficam. */
  anchors?: TopographyAnchor[];
  /** false: o mouse só move a câmera (parallax); hover e clique vêm do controlRef. */
  pointerEffects?: boolean;
  /** chamado a cada quadro com o topo de cada pico; o array é reaproveitado entre quadros. */
  onProject?: (points: readonly TopographyPoint[]) => void;
  controlRef?: MutableRefObject<TopographyControl | null>;
  className?: string;
  style?: CSSProperties;
}

declare const Topography: FC<TopographyProps>;
export default Topography;

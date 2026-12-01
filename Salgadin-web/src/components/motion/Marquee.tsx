import type { ReactNode } from "react";

interface MarqueeProps {
  children: ReactNode;
  /** "x" (esquerda/direita) ou "y" (cima/baixo). */
  axis?: "x" | "y";
  reverse?: boolean;
  /** Duracao de um ciclo completo, em segundos. */
  duration?: number;
  className?: string;
  /** Rotulo para leitores de tela; o conteudo animado fica oculto para eles. */
  label: string;
}

/**
 * Carrossel continuo. O conteudo e renderizado duas vezes para o loop nao ter
 * emenda; pausa ao passar o mouse e para com "reduzir movimento".
 */
export function Marquee({ children, axis = "x", reverse = false, duration = 40, className = "", label }: MarqueeProps) {
  return (
    <div
      role="img"
      aria-label={label}
      data-axis={axis}
      data-direction={reverse ? "reverse" : "normal"}
      style={{ ["--marquee-duration" as string]: `${duration}s` }}
      className={`salgadin-marquee ${axis === "y" ? "salgadin-marquee--fade-y" : "salgadin-marquee--fade-x"} ${className}`}
    >
      <div className="salgadin-marquee__track" aria-hidden="true">
        <div className={axis === "y" ? "flex flex-col" : "flex"}>{children}</div>
        <div className={axis === "y" ? "flex flex-col" : "flex"}>{children}</div>
      </div>
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useMotionValueEvent, useReducedMotion, useScroll } from "framer-motion";
import { Coffee } from "lucide-react";
import { AnimatedNumber } from "../../components/motion/AnimatedNumber";
import { MOTION_EASE } from "../../lib/motion";

const PRICE = 7.5;

const stages = [
  { value: PRICE, label: "Um café", text: "Nada demais. É só um café, a caminho do trabalho." },
  { value: PRICE * 5, label: "Por semana", text: "De segunda a sexta. Ainda parece pouco." },
  { value: PRICE * 22, label: "Por mês", text: "22 cafés no mês. Você lembra de todos eles?" },
  { value: PRICE * 5 * 52, label: "Por ano", text: "O mesmo café de R$ 7,50, 260 vezes. O pequeno, repetido, ficou grande." },
];

const currency = (value: number, digits?: number) =>
  value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: digits ?? (value < 100 ? 2 : 0),
    maximumFractionDigits: digits ?? (value < 100 ? 2 : 0),
  });

const lines = [
  { period: "Em 1 dia", cups: 1 },
  { period: "Em 1 semana", cups: 5 },
  { period: "Em 1 mês", cups: 22 },
  { period: "Em 1 ano", cups: 260 },
];

/**
 * Comanda da padaria: o mesmo cafe, sempre R$ 7,50, impresso de novo a cada
 * etapa. Cada linha tem o mesmo tamanho, entao o valor pequeno nao some e o
 * grande nao domina; quem cresce e o total (e a quantidade de cafes).
 */
function CafeReceipt({ stage }: { stage: number }) {
  const reduceMotion = useReducedMotion();
  const isYear = stage === lines.length - 1;
  return (
    <div className="relative mx-auto w-full max-w-md">
      <div className="rounded-2xl border border-border bg-surface-2/50 px-5 pb-5 pt-6 font-mono sm:px-6">
        <div className="text-center">
          <p className="font-sans text-base font-medium text-foreground">Padaria da esquina</p>
          <p className="mt-0.5 text-xs text-foreground-subtle">Comanda · Café coado · {currency(PRICE)} cada</p>
        </div>

        <div className="my-4 border-t border-dashed border-foreground-subtle/40" />

        <ul className="space-y-2.5">
          {lines.map((line, index) => {
            const printed = index <= stage;
            return (
              <motion.li
                key={line.period}
                initial={false}
                animate={{ opacity: printed ? 1 : 0.28, x: printed || reduceMotion ? 0 : -4 }}
                transition={{ duration: 0.4, ease: MOTION_EASE }}
                className={`flex items-baseline gap-2 text-sm ${index === stage ? "text-foreground" : "text-foreground-muted"}`}
              >
                <span className="shrink-0">{printed ? line.period : "·····"}</span>
                <span className="shrink-0 text-xs text-foreground-subtle tabular-nums">{printed ? `${line.cups}×` : ""}</span>
                <span className="min-w-0 flex-1 translate-y-[-3px] border-b border-dotted border-foreground-subtle/40" />
                <span className={`shrink-0 tabular-nums ${index === stage ? "font-medium text-primary" : ""}`}>
                  {printed ? currency(PRICE * line.cups, 2) : "—"}
                </span>
              </motion.li>
            );
          })}
        </ul>

        <div className="my-4 border-t border-dashed border-foreground-subtle/40" />

        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-xs text-foreground-subtle">Cafés na conta</p>
            <p className="mt-0.5 inline-flex items-center gap-1.5 text-base text-foreground">
              <Coffee size={16} className="text-primary" aria-hidden />
              <AnimatedNumber value={lines[stage].cups} format={(n) => String(Math.round(n))} duration={0.8} className="font-medium tabular-nums" />
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs text-foreground-subtle">Total</p>
            <AnimatedNumber
              value={stages[stage].value}
              format={(n) => currency(n, 2)}
              duration={0.8}
              className="mt-0.5 block font-sans text-2xl font-medium tabular-nums text-foreground"
            />
          </div>
        </div>
      </div>

      {/* Carimbo no fim do ano */}
      <AnimatePresence>
        {isYear && (
          <motion.div
            key="stamp"
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 1.6, rotate: -18 }}
            animate={{ opacity: 1, scale: 1, rotate: -10 }}
            exit={{ opacity: 0 }}
            transition={{ type: "spring", stiffness: 420, damping: 22, delay: 0.25 }}
            className="pointer-events-none absolute -right-2 -top-9 rounded-lg border-2 border-primary bg-surface px-3 py-1.5 text-center font-sans text-primary shadow-[var(--shadow-overlay)] sm:-right-6 sm:-top-5"
          >
            <p className="text-sm font-semibold uppercase tracking-wide">260 cafés</p>
            <p className="text-[11px] font-medium">em um ano</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * Narrativa por rolagem: o bloco fica fixo na tela; a cada etapa o valor cresce,
 * e a comanda imprime o mesmo cafe repetido no tempo. Sem trocas de cor.
 */
export function CoxinhaStory() {
  const ref = useRef<HTMLElement>(null);
  const reduceMotion = useReducedMotion();
  const [stage, setStage] = useState(0);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });

  const syncStage = (progress: number) => {
    const next = Math.min(stages.length - 1, Math.max(0, Math.floor(progress * stages.length)));
    setStage((current) => (current === next ? current : next));
  };

  useMotionValueEvent(scrollYProgress, "change", syncStage);

  // Quem abre a pagina ja no meio da narrativa (ex.: link com #efeito) ve a etapa certa.
  useEffect(() => {
    syncStage(scrollYProgress.get());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const current = stages[stage];

  return (
    <section
      id="efeito"
      ref={ref}
      aria-labelledby="efeito-title"
      className="relative scroll-mt-16"
      style={{ height: `${stages.length * 85}vh` }}
    >
      <div className="sticky top-0 h-[100svh] overflow-hidden">
        <div className="relative mx-auto grid h-full w-full max-w-6xl content-center items-center gap-8 px-4 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:gap-14">
          {/* Texto e valor */}
          <div className="min-w-0">
            <h2
              id="efeito-title"
              className="text-ui font-medium text-primary"
            >
              O efeito coxinha
            </h2>

            <AnimatePresence mode="wait" initial={false}>
              <motion.p
                key={current.label}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.25, ease: MOTION_EASE }}
                className="mt-5 text-base text-foreground-muted"
              >
                {current.label}
              </motion.p>
            </AnimatePresence>

            <AnimatedNumber
              value={current.value}
              format={(value) => currency(value)}
              duration={0.8}
              className="mt-1 block text-6xl font-medium tabular-nums tracking-[-0.05em] text-foreground sm:text-7xl lg:text-[7.5rem] lg:leading-none"
            />

            <div className="mt-6 min-h-[4.5rem] max-w-md">
              <AnimatePresence mode="wait" initial={false}>
                <motion.p
                  key={current.text}
                  initial={{ opacity: 0, y: 10, filter: reduceMotion ? "none" : "blur(4px)" }}
                  animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.35, ease: MOTION_EASE }}
                  className="text-xl leading-snug text-foreground sm:text-2xl"
                >
                  {current.text}
                </motion.p>
              </AnimatePresence>
            </div>

            <ol className="mt-8 flex gap-2" aria-label="Etapas">
              {stages.map((item, index) => (
                <li key={item.label} className="flex-1" aria-current={index === stage ? "step" : undefined}>
                  <span className="block h-1 overflow-hidden rounded-full bg-surface-3">
                    <motion.span
                      className="block h-full rounded-full bg-primary"
                      initial={false}
                      animate={{ width: index <= stage ? "100%" : "0%" }}
                      transition={{ duration: 0.4, ease: MOTION_EASE }}
                    />
                  </span>
                  <span
                    className={`mt-2 block text-xs transition-colors ${index === stage ? "text-foreground" : "text-foreground-subtle"}`}
                  >
                    {item.label}
                  </span>
                </li>
              ))}
            </ol>
          </div>

          {/* O mesmo cafe, repetido */}
          <div
            className="relative min-w-0 rounded-[28px] border border-border bg-surface p-5 shadow-[var(--shadow-overlay)] sm:p-8"
            role="img"
            aria-label={`${current.label}: ${currency(current.value)}`}
          >
            <div aria-hidden>
              <CafeReceipt stage={stage} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

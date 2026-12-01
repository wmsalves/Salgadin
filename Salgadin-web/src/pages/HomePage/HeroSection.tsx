import { Link } from "react-router-dom";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { motion } from "framer-motion";
import { useAuth } from "../../hooks/useAuth";
import { Marquee } from "../../components/motion/Marquee";
import { MOTION_EASE } from "../../lib/motion";

const trustCues = ["Grátis para começar", "Sem conectar o banco", "Celular e computador"];

type Receipt = { name: string; category: string; value: string; time: string; tone: string };

const columnA: Receipt[] = [
  { name: "Café na padaria", category: "Alimentação", value: "R$ 7,50", time: "07:42", tone: "bg-primary" },
  { name: "Ônibus", category: "Transporte", value: "R$ 4,40", time: "08:05", tone: "bg-[var(--chart-high-expense)]" },
  { name: "Coxinha e suco", category: "Alimentação", value: "R$ 14,90", time: "10:30", tone: "bg-primary" },
  { name: "Água com gás", category: "Alimentação", value: "R$ 5,00", time: "13:12", tone: "bg-primary" },
  { name: "Streaming", category: "Lazer", value: "R$ 39,90", time: "dia 18", tone: "bg-foreground-subtle" },
];

const columnB: Receipt[] = [
  { name: "Uber para o trabalho", category: "Transporte", value: "R$ 23,40", time: "08:50", tone: "bg-[var(--chart-high-expense)]" },
  { name: "Pastel na feira", category: "Alimentação", value: "R$ 12,00", time: "11:15", tone: "bg-primary" },
  { name: "Delivery", category: "Alimentação", value: "R$ 45,90", time: "20:40", tone: "bg-primary" },
  { name: "Chiclete", category: "Outros", value: "R$ 3,50", time: "16:02", tone: "bg-foreground-subtle" },
  { name: "Cinema", category: "Lazer", value: "R$ 32,00", time: "19:00", tone: "bg-foreground-subtle" },
];

function ReceiptCard({ item }: { item: Receipt }) {
  return (
    <div className="mb-3 flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.06] px-3.5 py-3">
      <span className={`h-2 w-2 shrink-0 rounded-full ${item.tone}`} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm text-white">{item.name}</p>
        <p className="truncate text-xs text-white/55">
          {item.category} · {item.time}
        </p>
      </div>
      <span className="shrink-0 text-sm font-medium tabular-nums text-white">−{item.value}</span>
    </div>
  );
}

export function HeroSection() {
  const { isAuthenticated } = useAuth();
  const primaryHref = isAuthenticated ? "/dashboard" : "/signup";
  const primaryLabel = isAuthenticated ? "Acessar minha conta" : "Começar grátis";

  return (
    <div className="relative isolate overflow-hidden">
      {/* Textura de pontos que some nas bordas + brilho quente atras do painel */}
      <div
        aria-hidden
        className="salgadin-dot-grid pointer-events-none absolute inset-0 -z-10"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -right-40 top-10 -z-10 h-[38rem] w-[38rem] rounded-full opacity-70 blur-3xl"
        style={{ background: "radial-gradient(circle, rgb(var(--ring-color) / 0.22), transparent 65%)" }}
      />
    <section
      aria-labelledby="hero-heading"
      className="mx-auto grid w-full max-w-7xl min-w-0 items-center gap-12 px-4 pb-16 pt-12 sm:pt-16 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-16 lg:pb-24 lg:pt-20"
    >
      <div className="min-w-0">
        <h1 id="hero-heading" className="max-w-xl text-4xl font-medium text-foreground sm:text-5xl lg:text-6xl">
          Controle seus pequenos gastos <span className="text-primary">antes que eles cresçam.</span>
        </h1>
        <p className="mt-6 max-w-lg text-base text-foreground-muted sm:text-lg">
          Registre um café em dois segundos e saiba, todo dia, quanto ainda dá para gastar até o fim do mês.
        </p>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
          <Link
            to={primaryHref}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[var(--radius-control)] bg-primary px-6 text-sm font-medium text-[var(--color-on-primary)] transition-colors hover:bg-primary-strong soft-press"
          >
            {primaryLabel}
            <ArrowRight size={16} />
          </Link>
          <a
            href="#efeito"
            className="inline-flex min-h-12 items-center justify-center rounded-[var(--radius-control)] border border-border bg-surface px-6 text-sm font-medium text-foreground transition-colors hover:bg-surface-2 soft-press"
          >
            Ver o efeito coxinha
          </a>
        </div>

        <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-1.5 text-ui text-foreground-muted">
          {trustCues.map((cue) => (
            <li key={cue} className="inline-flex items-center gap-1.5">
              <CheckCircle2 size={15} className="text-success" aria-hidden />
              {cue}
            </li>
          ))}
        </ul>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: MOTION_EASE, delay: 0.1 }}
        className="relative min-w-0"
      >
        <div className="relative overflow-hidden rounded-[28px] bg-[#1c1714] p-4 shadow-[var(--shadow-overlay)] ring-1 ring-black/5 sm:p-5 dark:bg-[#211d1a] dark:ring-white/10">
          <div className="mb-4 flex items-center justify-between px-1">
            <p className="text-ui text-white/70">Seu dia, gasto a gasto</p>
            <span className="inline-flex items-center gap-1.5 text-xs text-white/55">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary motion-reduce:animate-none" />
              ao vivo
            </span>
          </div>
          <div className="grid h-[22rem] grid-cols-1 gap-3 sm:h-[26rem] sm:grid-cols-2">
            <Marquee axis="y" duration={28} label="Exemplos de pequenos gastos do dia" className="h-full">
              {columnA.map((item) => (
                <ReceiptCard key={item.name} item={item} />
              ))}
            </Marquee>
            <Marquee axis="y" reverse duration={34} label="Mais exemplos de pequenos gastos" className="hidden h-full sm:block">
              {columnB.map((item) => (
                <ReceiptCard key={item.name} item={item} />
              ))}
            </Marquee>
          </div>

          <div className="pointer-events-none absolute inset-x-4 bottom-4 sm:inset-x-5 sm:bottom-5">
            <div className="rounded-2xl bg-surface p-4 shadow-[var(--shadow-overlay)]">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <p className="text-xs text-foreground-subtle">Pequenos gastos este mês</p>
                  <p className="mt-0.5 text-2xl font-medium tabular-nums text-foreground">R$ 386,40</p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-foreground-subtle">No ritmo atual</p>
                  <p className="text-sm font-medium tabular-nums text-primary">R$ 4.636/ano</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </section>
    </div>
  );
}

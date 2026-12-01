import { useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, Plus, ReceiptText } from "lucide-react";
import { MOTION_EASE } from "../../lib/motion";
import { ProductPreview } from "./ProductPreview";

// ---------- Linha generica (texto | visual), alternando os lados ----------

function FeatureRow({
  eyebrow,
  title,
  text,
  points,
  visual,
  reverse = false,
}: {
  eyebrow: string;
  title: string;
  text: string;
  points: string[];
  visual: ReactNode;
  reverse?: boolean;
}) {
  return (
    <motion.article
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.25 }}
      transition={{ duration: 0.6, ease: MOTION_EASE }}
      className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16"
    >
      <div className={`min-w-0 ${reverse ? "lg:order-2" : ""}`}>
        <p className="text-ui font-medium text-primary">{eyebrow}</p>
        <h3 className="mt-3 max-w-md text-3xl font-medium text-foreground sm:text-4xl">{title}</h3>
        <p className="mt-4 max-w-md text-base text-foreground-muted">{text}</p>
        <ul className="mt-6 space-y-2.5">
          {points.map((point) => (
            <li key={point} className="flex items-start gap-2.5 text-sm text-foreground">
              <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-success/12 text-success">
                <Check size={12} />
              </span>
              {point}
            </li>
          ))}
        </ul>
      </div>
      <div className={`min-w-0 ${reverse ? "lg:order-1" : ""}`}>{visual}</div>
    </motion.article>
  );
}

function DarkPanel({ children }: { children: ReactNode }) {
  return (
    <div className="relative overflow-hidden rounded-[28px] bg-[#1c1714] p-6 shadow-[var(--shadow-overlay)] sm:p-8 dark:bg-[#211d1a] dark:ring-1 dark:ring-white/10">
      {children}
    </div>
  );
}

// ---------- Visual 1: registro rapido sendo "digitado" ----------

const examples = [
  { text: "café 7,50", result: "Café", value: "R$ 7,50", category: "Alimentação" },
  { text: "uber 23,40 ontem", result: "Uber", value: "R$ 23,40", category: "Transporte, ontem" },
  { text: "coxinha 8", result: "Coxinha", value: "R$ 8,00", category: "Alimentação" },
];

function TypingDemo() {
  const reduceMotion = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [typed, setTyped] = useState(reduceMotion ? examples[0].text : "");
  const [done, setDone] = useState(Boolean(reduceMotion));
  const example = examples[index];

  useEffect(() => {
    if (reduceMotion) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    let i = 0;
    setTyped("");
    setDone(false);
    const type = () => {
      if (cancelled) return;
      i += 1;
      setTyped(example.text.slice(0, i));
      if (i < example.text.length) {
        timer = setTimeout(type, 70 + Math.random() * 60);
      } else {
        timer = setTimeout(() => {
          if (cancelled) return;
          setDone(true);
          timer = setTimeout(() => !cancelled && setIndex((n) => (n + 1) % examples.length), 2200);
        }, 350);
      }
    };
    timer = setTimeout(type, 500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [example, reduceMotion]);

  return (
    <DarkPanel>
      <div aria-hidden="true">
        <p className="text-ui text-white/60">Registrar gasto</p>
        <div className="mt-3 flex gap-2">
          <div className="flex h-12 min-w-0 flex-1 items-center rounded-xl border border-white/15 bg-white/[0.06] px-4 text-base text-white">
            {typed}
            <span className="ml-0.5 h-5 w-px animate-pulse bg-white motion-reduce:animate-none" />
          </div>
          <span className="inline-flex h-12 items-center gap-1.5 rounded-xl bg-primary px-4 text-sm font-medium text-white">
            <Plus size={15} />
            <span className="hidden sm:inline">Registrar</span>
          </span>
        </div>
        <div className="mt-6 min-h-[5.5rem]">
          <AnimatePresence mode="wait">
            {done && (
              <motion.div
                key={example.text}
                initial={{ opacity: 0, y: 10, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.3, ease: MOTION_EASE }}
                className="flex items-center gap-3 rounded-2xl bg-surface p-4"
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-success/15 text-success">
                  <Check size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground">{example.result} registrado</p>
                  <p className="text-xs text-foreground-subtle">{example.category}</p>
                </div>
                <span className="text-sm font-medium tabular-nums text-foreground">−{example.value}</span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <p className="mt-2 text-xs text-white/45">Valor, data e categoria entendidos a partir do texto.</p>
      </div>
    </DarkPanel>
  );
}

// ---------- Visual 3: habitos projetados no ano ----------

const habits = [
  { name: "Café", meta: "18× em 90 dias · média R$ 7,50", year: 548, width: "100%" },
  { name: "Uber", meta: "9× em 90 dias · média R$ 22,10", year: 404, width: "74%" },
  { name: "Coxinha", meta: "11× em 90 dias · média R$ 8,40", year: 281, width: "51%" },
];

function HabitsVisual() {
  return (
    <DarkPanel>
      <div aria-hidden="true" className="rounded-2xl bg-surface p-5">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-foreground">Seu efeito coxinha</p>
            <p className="text-xs text-foreground-subtle">No ritmo dos últimos 90 dias</p>
          </div>
          <p className="text-ui text-foreground-muted">
            Juntos: <span className="font-medium tabular-nums text-foreground">R$ 1.233</span>/ano
          </p>
        </div>
        <motion.ul
          className="mt-5 space-y-4"
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, amount: 0.4 }}
          transition={{ staggerChildren: 0.12 }}
        >
          {habits.map((habit) => (
            <motion.li key={habit.name} variants={{ hidden: {}, show: {} }}>
              <div className="flex items-baseline justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">{habit.name}</p>
                  <p className="truncate text-xs text-foreground-subtle tabular-nums">{habit.meta}</p>
                </div>
                <p className="shrink-0 text-base font-medium tabular-nums text-foreground">
                  R$ {habit.year}
                  <span className="ml-1 text-xs font-normal text-foreground-subtle">/ano</span>
                </p>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2">
                <motion.div
                  className="h-full rounded-full bg-primary"
                  variants={{
                    hidden: { width: 0 },
                    show: { width: habit.width, transition: { duration: 0.8, ease: MOTION_EASE } },
                  }}
                />
              </div>
            </motion.li>
          ))}
        </motion.ul>
      </div>
    </DarkPanel>
  );
}

// ---------- Visual 4: app instalado com atalho ----------

function PhoneVisual() {
  return (
    <div className="relative overflow-hidden rounded-[28px] border border-border bg-surface-2 px-6 pt-8 sm:px-10" aria-hidden="true">
      <div className="mx-auto w-full max-w-[260px] rounded-t-[36px] border-[6px] border-b-0 border-[#1c1714] bg-[#f3efe9] px-5 pb-10 pt-8 dark:bg-[#2b2622]">
        <div className="mx-auto mb-6 h-1.5 w-16 rounded-full bg-[#1c1714]/20" />
        <div className="grid grid-cols-4 gap-4">
          {Array.from({ length: 7 }).map((_, i) => (
            <span key={i} className="aspect-square rounded-2xl bg-[#1c1714]/10 dark:bg-white/10" />
          ))}
          <div className="relative">
            <img src="/icons/icon-192.png" alt="" className="aspect-square w-full rounded-2xl bg-white shadow-sm" />
            <motion.div
              initial={{ opacity: 0, y: 8, scale: 0.96 }}
              whileInView={{ opacity: 1, y: 0, scale: 1 }}
              viewport={{ once: true, amount: 0.6 }}
              transition={{ duration: 0.4, delay: 0.3, ease: MOTION_EASE }}
              className="absolute right-0 top-[calc(100%+8px)] z-10 w-44 overflow-hidden rounded-2xl bg-surface text-left shadow-[var(--shadow-overlay)]"
            >
              <p className="flex items-center gap-2 px-3.5 py-2.5 text-ui text-foreground">
                <Plus size={14} className="text-primary" /> Registrar gasto
              </p>
              <p className="flex items-center gap-2 border-t border-border px-3.5 py-2.5 text-ui text-foreground">
                <ReceiptText size={14} className="text-foreground-subtle" /> Lançamentos
              </p>
            </motion.div>
          </div>
        </div>
        <p className="mt-2 text-right text-[11px] text-foreground-muted">Salgadin</p>
        <div className="h-20" />
      </div>
    </div>
  );
}

// ---------- Secao ----------

export function FeatureRows() {
  return (
    <section id="features" aria-labelledby="features-title" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-20 sm:py-28">
      <h2 id="features-title" className="max-w-2xl text-3xl font-medium text-foreground sm:text-4xl">
        Simples de usar todo dia. Claro o bastante para mudar um hábito.
      </h2>

      <div className="mt-16 space-y-24 sm:space-y-32">
        <FeatureRow
          eyebrow="Registro rápido"
          title="Escreva como você falaria"
          text="Nada de formulário para um café. Digite o gasto do jeito que vier à cabeça e o Salgadin entende o resto."
          points={["Valor e data a partir do texto", "Categoria aprendida com o seu histórico", "Atalhos para o que você mais repete"]}
          visual={<TypingDemo />}
        />
        <FeatureRow
          reverse
          eyebrow="Seu mês, em um número"
          title="Saiba quanto ainda dá para gastar hoje"
          text="Receitas, contas fixas que ainda vão chegar e o que você já gastou viram um valor por dia, sempre atualizado."
          points={["Contas fixas entram antes de vencer", "Barra do mês: pequenos gastos, fixos e livre", "Metas por categoria com aviso"]}
          visual={<ProductPreview compact />}
        />
        <FeatureRow
          eyebrow="Seus hábitos"
          title="Veja quanto um hábito custa no ano"
          text="Quando um gasto pequeno se repete, ele vira hábito. O Salgadin mostra quanto esse hábito custa se o ritmo continuar."
          points={["Calculado com os seus últimos 90 dias", "Sem julgamento: só o número, para você decidir", "Atualiza a cada registro"]}
          visual={<HabitsVisual />}
        />
        <FeatureRow
          reverse
          eyebrow="Sempre à mão"
          title="Instale no celular, registre em um toque"
          text="Adicione o Salgadin à tela inicial e pressione o ícone para registrar um gasto direto, sem abrir menus."
          points={["Funciona no celular e no computador", "Abre rápido, mesmo com internet lenta", "Seus dados ficam na sua conta"]}
          visual={<PhoneVisual />}
        />
      </div>
    </section>
  );
}

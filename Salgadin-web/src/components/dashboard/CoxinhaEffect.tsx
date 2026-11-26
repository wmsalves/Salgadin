import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { formatApiDate } from "../../lib/dates";
import { MOTION_EASE } from "../../lib/motion";
import { getExpenseHabits, type ExpenseHabit } from "../../services/expenseService";
import { AnimatedNumber } from "../motion/AnimatedNumber";

const currency = (value: number, digits = 2) =>
  value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

const wholeCurrency = (value: number) => currency(value, 0);

interface CoxinhaEffectProps {
  /** Muda quando o painel recarrega (ex.: depois de um registro rapido). */
  refreshKey: number;
}

/**
 * "Seu efeito coxinha": os pequenos gastos que viraram habito e quanto
 * custam por ano se o ritmo dos ultimos 90 dias continuar.
 */
export function CoxinhaEffect({ refreshKey }: CoxinhaEffectProps) {
  const [habits, setHabits] = useState<ExpenseHabit[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    getExpenseHabits(formatApiDate(new Date()), 3)
      .then((data) => {
        if (!active) return;
        setHabits(data);
        setFailed(false);
      })
      .catch((err) => {
        console.error("Falha ao carregar hábitos:", err);
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [refreshKey]);

  if (failed) return null;

  const yearlyTotal = habits?.reduce((sum, habit) => sum + habit.yearlyProjection, 0) ?? 0;
  const max = Math.max(...(habits ?? []).map((habit) => habit.yearlyProjection), 1);

  return (
    <section aria-labelledby="coxinha-effect-title" className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id="coxinha-effect-title" className="text-base font-medium text-foreground">
            Seu efeito coxinha
          </h2>
          <p className="mt-0.5 text-ui text-foreground-muted">
            Pequenos gastos que viraram hábito, no ritmo dos últimos 90 dias.
          </p>
        </div>
        {habits && habits.length > 1 && (
          <p className="text-ui text-foreground-muted sm:text-right">
            Juntos:{" "}
            <AnimatedNumber
              value={yearlyTotal}
              format={wholeCurrency}
              className="font-medium text-foreground tabular-nums"
            />{" "}
            por ano
          </p>
        )}
      </div>

      {habits === null ? (
        <div className="mt-5 space-y-3" aria-busy="true" aria-label="Carregando hábitos">
          {[0, 1].map((index) => (
            <div key={index} className="h-12 animate-pulse rounded-xl bg-surface-2" />
          ))}
        </div>
      ) : habits.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-border px-4 py-5 text-center text-ui text-foreground-muted">
          Quando um gasto pequeno se repetir três vezes, como um café ou um lanche, ele aparece aqui com
          quanto custa no ano.
        </p>
      ) : (
        <ul className="mt-5 space-y-4">
          {habits.map((habit) => (
            <li key={habit.description}>
              <div className="flex items-baseline justify-between gap-4">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">{habit.description}</p>
                  <p className="truncate text-xs text-foreground-subtle tabular-nums">
                    {habit.occurrences}× em 90 dias · média {currency(habit.averageTicket)}
                    {habit.thisMonthCount > 0 && ` · ${habit.thisMonthCount} este mês`}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-base font-medium text-foreground tabular-nums">
                    <AnimatedNumber value={habit.yearlyProjection} format={wholeCurrency} />
                    <span className="ml-1 text-xs font-normal text-foreground-subtle">/ano</span>
                  </p>
                  <p className="text-xs text-foreground-subtle tabular-nums">
                    {wholeCurrency(habit.monthlyAverage)}/mês
                  </p>
                </div>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2">
                <motion.div
                  className="h-full rounded-full bg-primary"
                  initial={{ width: 0 }}
                  animate={{ width: `${(habit.yearlyProjection / max) * 100}%` }}
                  transition={{ duration: 0.6, ease: MOTION_EASE }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

import { Marquee } from "../../components/motion/Marquee";

const words = ["café", "coxinha", "uber", "pastel", "delivery", "ônibus", "lanche", "streaming", "açaí", "estacionamento"];

/** Faixa horizontal com os pequenos gastos de todo dia. */
export function WordBand() {
  return (
    <div className="border-y border-border bg-surface py-6">
      <Marquee duration={45} label="Pequenos gastos de todo dia: café, coxinha, uber, pastel, delivery e outros">
        {words.map((word) => (
          <span key={word} className="flex items-center gap-8 pr-8 text-4xl font-medium tracking-[-0.03em] text-foreground sm:text-5xl">
            {word}
            <span className="h-2 w-2 rounded-full bg-primary" />
          </span>
        ))}
      </Marquee>
    </div>
  );
}

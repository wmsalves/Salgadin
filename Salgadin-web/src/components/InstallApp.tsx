import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Download, Share, SquarePlus, X } from "lucide-react";
import { Modal } from "./ui/Modal";
import { useInstallApp } from "../hooks/useInstallApp";
import { collapseMotion } from "../lib/motion";

const BANNER_DISMISSED_KEY = "@Salgadin:install-banner-dismissed";

function readDismissed() {
  try {
    return window.localStorage.getItem(BANNER_DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

function saveDismissed() {
  try {
    window.localStorage.setItem(BANNER_DISMISSED_KEY, "1");
  } catch {
    // Sem armazenamento (aba privada): o aviso volta na proxima visita.
  }
}

/** Passos do iPhone/iPad: a Apple nao deixa abrir a instalacao por botao. */
function IosInstallSteps({ open, onClose }: { open: boolean; onClose: () => void }) {
  const steps = [
    {
      icon: Share,
      title: "Toque em Compartilhar",
      text: "O quadrado com a seta para cima, na barra do Safari.",
    },
    {
      icon: SquarePlus,
      title: "Escolha \"Adicionar à Tela de Início\"",
      text: "Role a lista se não aparecer de primeira, e toque em Adicionar.",
    },
  ];

  return (
    <Modal open={open} onClose={onClose} title="Instalar no iPhone" description="Leva dois toques, pelo Safari.">
      <ol className="space-y-4">
        {steps.map((step, index) => (
          <li key={step.title} className="flex gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
              <step.icon size={18} aria-hidden />
            </span>
            <div>
              <p className="text-sm font-medium text-foreground">
                {index + 1}. {step.title}
              </p>
              <p className="mt-0.5 text-ui text-foreground-muted">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-5 rounded-xl bg-surface-2 px-4 py-3 text-ui text-foreground-muted">
        Depois é só abrir pelo ícone do Salgadin: ele abre em tela cheia, sem a barra do navegador.
      </p>
    </Modal>
  );
}

/** Cartao em Conta: mostra o estado e o jeito certo de instalar em cada aparelho. */
export function InstallAppCard() {
  const { status, install } = useInstallApp();
  const [showIosSteps, setShowIosSteps] = useState(false);
  const [declined, setDeclined] = useState(false);

  async function handleInstall() {
    const outcome = await install();
    setDeclined(outcome === "dismissed");
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4 rounded-2xl border border-border bg-surface-2 p-4">
        <img src="/icons/icon-192.png" alt="" className="h-12 w-12 shrink-0 rounded-xl bg-white shadow-sm" />
        <div className="min-w-0 flex-1">
          {status === "installed" ? (
            <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
              <CheckCircle2 size={16} className="text-success" aria-hidden />
              Instalado neste aparelho
            </p>
          ) : (
            <p className="text-sm font-medium text-foreground">Salgadin na tela inicial</p>
          )}
          <p className="mt-0.5 text-ui text-foreground-muted">
            {status === "installed"
              ? "Pressione o ícone e escolha \"Registrar gasto\" para anotar sem abrir menus."
              : "Abre em tela cheia e registra um café em um toque, direto do ícone."}
          </p>
        </div>
      </div>

      {status === "available" && (
        <button
          type="button"
          onClick={() => void handleInstall()}
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[var(--radius-control)] bg-primary px-4 text-sm font-medium text-[var(--color-on-primary)] transition-colors hover:bg-primary-strong soft-press sm:w-auto"
        >
          <Download size={16} aria-hidden />
          Instalar o app
        </button>
      )}

      {status === "ios" && (
        <button
          type="button"
          onClick={() => setShowIosSteps(true)}
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[var(--radius-control)] bg-primary px-4 text-sm font-medium text-[var(--color-on-primary)] transition-colors hover:bg-primary-strong soft-press sm:w-auto"
        >
          <SquarePlus size={16} aria-hidden />
          Ver como instalar
        </button>
      )}

      {status === "unsupported" && (
        <p className="text-ui text-foreground-muted">
          {declined
            ? "Tudo bem. Se mudar de ideia, use \"Instalar app\" no menu do navegador."
            : "Para instalar, abra o Salgadin no Chrome ou no Edge (Android e computador) ou no Safari (iPhone)."}
        </p>
      )}

      <IosInstallSteps open={showIosSteps} onClose={() => setShowIosSteps(false)} />
    </div>
  );
}

/**
 * Aviso discreto no Inicio, so no celular e so para quem ainda pode instalar.
 * Fechou, nao volta (fica salvo no aparelho).
 */
export function InstallAppBanner() {
  const { status, install } = useInstallApp();
  const [dismissed, setDismissed] = useState(readDismissed);
  const [showIosSteps, setShowIosSteps] = useState(false);

  const visible = !dismissed && (status === "available" || status === "ios");

  function dismiss() {
    saveDismissed();
    setDismissed(true);
  }

  return (
    <>
      <AnimatePresence initial={false}>
        {visible && (
          <motion.section
            key="install-banner"
            {...collapseMotion}
            aria-label="Instalar o Salgadin"
            className="overflow-hidden sm:hidden"
          >
            <div className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-3.5">
              <img src="/icons/icon-192.png" alt="" className="h-11 w-11 shrink-0 rounded-xl bg-white shadow-sm" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-foreground">Salgadin na tela inicial</p>
                <p className="text-xs text-foreground-muted">Registre um café em um toque.</p>
              </div>
              <button
                type="button"
                onClick={() => (status === "ios" ? setShowIosSteps(true) : void install())}
                className="inline-flex min-h-10 shrink-0 items-center rounded-[var(--radius-control)] bg-primary px-3.5 text-ui font-medium text-[var(--color-on-primary)] soft-press"
              >
                {status === "ios" ? "Como instalar" : "Instalar"}
              </button>
              <button
                type="button"
                onClick={dismiss}
                aria-label="Dispensar aviso de instalação"
                className="-mr-1 grid h-10 w-8 shrink-0 place-items-center rounded-lg text-foreground-subtle transition-colors hover:text-foreground"
              >
                <X size={16} />
              </button>
            </div>
          </motion.section>
        )}
      </AnimatePresence>
      <IosInstallSteps open={showIosSteps} onClose={() => setShowIosSteps(false)} />
    </>
  );
}

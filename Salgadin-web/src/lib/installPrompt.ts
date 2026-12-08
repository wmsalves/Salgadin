/**
 * Guarda o aviso de "app instalavel" do navegador (evento beforeinstallprompt).
 * O evento chega uma vez, logo ao abrir a pagina, as vezes antes de qualquer
 * tela montar; por isso este modulo e importado no main.tsx e mantem o estado
 * para o hook useInstallApp.
 */

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

type Snapshot = { deferred: BeforeInstallPromptEvent | null; installed: boolean };

let snapshot: Snapshot = { deferred: null, installed: false };
const listeners = new Set<() => void>();

function setSnapshot(next: Partial<Snapshot>) {
  snapshot = { ...snapshot, ...next };
  listeners.forEach((listener) => listener());
}

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    // Sem isso o Chrome mostra a propria barra; o Salgadin oferece no momento certo.
    event.preventDefault();
    setSnapshot({ deferred: event as BeforeInstallPromptEvent });
  });

  window.addEventListener("appinstalled", () => {
    setSnapshot({ deferred: null, installed: true });
  });
}

export function subscribeInstallPrompt(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getInstallPromptSnapshot(): Snapshot {
  return snapshot;
}

/** Abre a janela de instalacao do navegador. So pode ser usado uma vez por evento. */
export async function promptInstall(): Promise<"accepted" | "dismissed" | "unavailable"> {
  const deferred = snapshot.deferred;
  if (!deferred) {
    return "unavailable";
  }

  await deferred.prompt();
  const { outcome } = await deferred.userChoice;
  setSnapshot({ deferred: null, installed: outcome === "accepted" || snapshot.installed });
  return outcome;
}

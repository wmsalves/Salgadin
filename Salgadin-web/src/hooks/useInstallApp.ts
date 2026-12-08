import { useSyncExternalStore } from "react";
import { getInstallPromptSnapshot, promptInstall, subscribeInstallPrompt } from "../lib/installPrompt";

/**
 * - installed: ja esta aberto como app (tela cheia) ou acabou de ser instalado.
 * - available: o navegador permite instalar com um toque (Chrome, Edge, Samsung...).
 * - ios: iPhone/iPad, onde a Apple nao abre janela; mostramos os passos.
 * - unsupported: navegador sem instalacao (ou ja recusada nesta visita).
 */
export type InstallStatus = "installed" | "available" | "ios" | "unsupported";

function isStandalone() {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return window.matchMedia?.("(display-mode: standalone)").matches || nav.standalone === true;
}

function isIos() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  // iPad com iPadOS se apresenta como Mac, mas tem tela de toque.
  return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

export function useInstallApp() {
  const snapshot = useSyncExternalStore(subscribeInstallPrompt, getInstallPromptSnapshot, getInstallPromptSnapshot);

  let status: InstallStatus;
  if (snapshot.installed || isStandalone()) {
    status = "installed";
  } else if (snapshot.deferred) {
    status = "available";
  } else if (isIos()) {
    status = "ios";
  } else {
    status = "unsupported";
  }

  return { status, install: promptInstall };
}

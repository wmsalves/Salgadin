import { AxiosError } from "axios";

/** Estado que as rotas de autenticacao trocam entre si via `navigate(..., { state })`. */
export type AuthLocationState = {
  /** Pagina que a pessoa tentou abrir antes de ir para o login (path + query). */
  from?: string;
  /** Email para preencher no login (ex.: depois de redefinir a senha). */
  email?: string;
  /** Mostra o aviso "Senha alterada" no login. */
  passwordReset?: boolean;
};

const DEFAULT_TARGET = "/dashboard";
const AUTH_PAGES = ["/login", "/signup", "/forgot", "/forgot-password", "/reset-password"];

export function readAuthState(state: unknown): AuthLocationState {
  return state && typeof state === "object" ? (state as AuthLocationState) : {};
}

/**
 * Para onde voltar depois do login. So aceita caminhos internos (nada de
 * `//outro-site` ou URLs absolutas) e nunca volta para as proprias telas de login.
 */
export function getRedirectTarget(state: unknown): string {
  const from = readAuthState(state).from;
  if (!from || !from.startsWith("/") || from.startsWith("//") || from.includes("\\")) {
    return DEFAULT_TARGET;
  }

  const path = from.split(/[?#]/)[0];
  return AUTH_PAGES.includes(path) ? DEFAULT_TARGET : from;
}

/** Mensagem da API (`detail`) quando existir; senao o texto de reserva. */
export function getApiErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof AxiosError) {
    const detail = error.response?.data?.detail;
    if (typeof detail === "string" && detail.trim()) {
      return detail;
    }
  }
  return fallback;
}

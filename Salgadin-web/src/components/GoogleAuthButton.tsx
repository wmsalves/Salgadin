import { useEffect, useRef, useState } from "react";
import { GoogleLogin, type CredentialResponse } from "@react-oauth/google";
import { Loader2 } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { loginWithGoogle } from "../services/authService";
import { useAuth } from "../hooks/useAuth";
import { getApiErrorMessage } from "../lib/authRedirect";

interface GoogleAuthButtonProps {
  text?: "signin_with" | "signup_with" | "continue_with" | "signin";
  /** Para onde ir depois de entrar. */
  redirectTo?: string;
  /**
   * Mostra tambem o "One Tap" do Google ("Continuar como Fulano"), que no
   * celular entra com um toque. Usado so na tela de login.
   */
  oneTap?: boolean;
}

const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim();

export function GoogleAuthButton({
  text = "continue_with",
  redirectTo = "/dashboard",
  oneTap = false,
}: GoogleAuthButtonProps) {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [buttonWidth, setButtonWidth] = useState(320);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) {
      return;
    }

    // O botao do Google aceita no maximo 400px de largura.
    const updateWidth = () => setButtonWidth(Math.min(400, Math.max(220, Math.floor(element.clientWidth))));
    updateWidth();

    const observer = new ResizeObserver(updateWidth);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  if (!googleClientId) {
    return null;
  }

  async function handleSuccess(response: CredentialResponse) {
    if (!response.credential) {
      setError("O Google não devolveu sua conta. Tente de novo.");
      return;
    }

    setError(null);
    setIsLoading(true);

    try {
      const authResponse = await loginWithGoogle(response.credential);
      login(authResponse.token);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      // A API explica o motivo (email nao verificado, conta ligada a outro Google...).
      setError(getApiErrorMessage(err, "Não foi possível entrar com o Google agora. Tente de novo em instantes."));
      setIsLoading(false);
    }
  }

  return (
    <div className="space-y-2">
      <div ref={containerRef} className="relative flex min-h-11 w-full justify-center" aria-busy={isLoading}>
        <div className={isLoading ? "pointer-events-none opacity-40 transition-opacity" : "transition-opacity"}>
          <GoogleLogin
            onSuccess={handleSuccess}
            onError={() => setError("Não foi possível abrir o login do Google. Tente de novo.")}
            text={text}
            theme="outline"
            size="large"
            shape="rectangular"
            logo_alignment="center"
            width={buttonWidth}
            useOneTap={oneTap}
            use_fedcm_for_prompt={oneTap}
            cancel_on_tap_outside
          />
        </div>
        {isLoading && (
          <span className="absolute inset-0 flex items-center justify-center gap-2 text-ui text-foreground-muted">
            <Loader2 size={16} className="animate-spin text-primary motion-reduce:animate-none" aria-hidden />
            Entrando com o Google...
          </span>
        )}
      </div>

      {error && (
        <p role="alert" className="text-center text-ui text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

import { ArrowLeft, Mail, MailCheck, Send } from "lucide-react";
import { Link } from "react-router-dom";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

import { Header } from "../components/Header";
import { Input } from "../components/ui/Input";
import { Button } from "../components/ui/Button";
import {
  forgotPasswordSchema,
  type ForgotPasswordFormValues,
} from "../lib/schemas";
import { forgotPassword } from "../services/authService";
import { getApiErrorMessage } from "../lib/authRedirect";
import { statusMotion } from "../lib/motion";

const RESEND_COOLDOWN_SECONDS = 60;

export default function ForgotPasswordPage() {
  const [apiError, setApiError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [isResending, setIsResending] = useState(false);
  const [resent, setResent] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
  });

  // Contagem regressiva do "Reenviar" (evita varios emails seguidos e o limite da API).
  useEffect(() => {
    if (cooldown <= 0) {
      return;
    }
    const timer = setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  async function send(email: string) {
    await forgotPassword({ email });
    setSentTo(email);
    setCooldown(RESEND_COOLDOWN_SECONDS);
  }

  async function onSubmit(data: ForgotPasswordFormValues) {
    setApiError(null);
    try {
      await send(data.email.trim());
    } catch (error) {
      setApiError(getApiErrorMessage(error, "Não foi possível enviar agora. Tente de novo em instantes."));
    }
  }

  async function resend() {
    if (!sentTo || cooldown > 0) {
      return;
    }
    setApiError(null);
    setResent(false);
    setIsResending(true);
    try {
      await send(sentTo);
      setResent(true);
    } catch (error) {
      setApiError(getApiErrorMessage(error, "Não foi possível reenviar agora. Tente de novo em instantes."));
    } finally {
      setIsResending(false);
    }
  }

  function switchEmail() {
    setSentTo(null);
    setResent(false);
    setApiError(null);
  }

  return (
    <div className="min-h-screen bg-background flex flex-col overflow-y-scroll">
      <Header />
      <main className="flex-1 flex flex-col items-center justify-center px-4 py-8">
        <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 sm:p-8">
          <AnimatePresence mode="wait" initial={false}>
            {sentTo ? (
              <motion.div key="sent" {...statusMotion}>
                <span className="grid h-12 w-12 place-items-center rounded-full bg-primary/12 text-primary">
                  <MailCheck size={22} aria-hidden />
                </span>
                <h1 className="mt-5 text-2xl font-medium text-foreground">Confira seu email</h1>
                <p className="mt-2 text-sm text-foreground-muted">
                  Se existir uma conta com{" "}
                  <span className="font-medium text-foreground break-all">{sentTo}</span>, enviamos as instruções
                  para entrar de novo. O link vale por 1 hora.
                </p>

                <ul className="mt-5 space-y-2 rounded-xl bg-surface-2 px-4 py-3.5 text-ui text-foreground-muted">
                  <li>Pode levar alguns minutos para chegar.</li>
                  <li>Não achou? Olhe também no spam e em Promoções.</li>
                  <li>Se você criou a conta com o Google, o email explica como entrar.</li>
                </ul>

                {import.meta.env.DEV && (
                  <p className="mt-3 text-xs text-foreground-subtle">
                    Em desenvolvimento, o link aparece nos logs da API.
                  </p>
                )}

                <div className="mt-6 space-y-3">
                  <Button
                    type="button"
                    variant="secondary"
                    className="w-full"
                    onClick={() => void resend()}
                    disabled={cooldown > 0 || isResending}
                    isLoading={isResending}
                    loadingIcon={<Send size={16} />}
                  >
                    {cooldown > 0 ? (
                      <span className="tabular-nums">Reenviar em {cooldown}s</span>
                    ) : isResending ? (
                      "Reenviando..."
                    ) : (
                      "Reenviar email"
                    )}
                  </Button>
                  <button
                    type="button"
                    onClick={switchEmail}
                    className="w-full text-center text-ui font-medium text-primary transition-colors hover:text-primary-strong"
                  >
                    Usar outro email
                  </button>
                </div>

                <AnimatePresence>
                  {resent && !apiError && (
                    <motion.p key="resent" role="status" {...statusMotion} className="mt-4 text-center text-ui text-success">
                      Enviamos de novo.
                    </motion.p>
                  )}
                </AnimatePresence>
              </motion.div>
            ) : (
              <motion.div key="form" {...statusMotion}>
                <header className="mb-6">
                  <h1 className="text-2xl font-medium text-foreground">Esqueceu a senha?</h1>
                  <p className="mt-1 text-sm text-foreground-muted">
                    Digite o email da sua conta. Vamos mandar um link para você criar uma senha nova.
                  </p>
                </header>

                <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
                  <Input
                    label="Email"
                    type="email"
                    autoComplete="email"
                    autoFocus
                    placeholder="seu@email.com"
                    icon={<Mail />}
                    error={errors.email}
                    {...register("email")}
                  />

                  <Button
                    type="submit"
                    isLoading={isSubmitting}
                    loadingIcon={<Send size={16} />}
                    className="w-full"
                  >
                    {isSubmitting ? "Enviando..." : "Enviar link"}
                  </Button>
                </form>
              </motion.div>
            )}
          </AnimatePresence>

          {apiError && (
            <p role="alert" className="mt-4 text-center text-ui text-danger">
              {apiError}
            </p>
          )}

          <Link
            to="/login"
            className="mt-6 inline-flex w-full items-center justify-center gap-1.5 text-ui text-foreground-muted transition-colors hover:text-foreground"
          >
            <ArrowLeft size={14} aria-hidden />
            Voltar para o login
          </Link>
        </div>
      </main>
    </div>
  );
}

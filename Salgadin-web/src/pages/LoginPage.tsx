import { CheckCircle2, Mail, Lock, LogIn } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";

import { Header } from "../components/Header";
import { GoogleAuthButton } from "../components/GoogleAuthButton";
import { Input } from "../components/ui/Input";
import { Button } from "../components/ui/Button";
import { loginSchema, type LoginFormValues } from "../lib/schemas";
import { loginUser } from "../services/authService";
import { useAuth } from "../hooks/useAuth";
import { getApiErrorMessage, getRedirectTarget, readAuthState } from "../lib/authRedirect";

// Conta de teste local: so existe em `npm run dev` e quando `npm run seed:dev`
// gravou as credenciais em .env.local. Em build de producao o bloco e removido.
const devLogin = import.meta.env.DEV
  ? {
      username: import.meta.env.VITE_DEV_LOGIN_EMAIL?.trim() ?? "",
      password: import.meta.env.VITE_DEV_LOGIN_PASSWORD ?? "",
    }
  : null;
const hasDevLogin = Boolean(devLogin?.username && devLogin.password);

export default function LoginPage() {
  const [apiError, setApiError] = useState<string | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();
  const authState = readAuthState(location.state);
  const redirectTo = getRedirectTarget(location.state);
  const hasGoogleAuth = Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim());

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: authState.email ?? "", password: "" },
  });

  async function onSubmit(data: LoginFormValues) {
    setApiError(null);
    try {
      const response = await loginUser(data);
      login(response.token);
      navigate(redirectTo, { replace: true });
    } catch (error) {
      setApiError(getApiErrorMessage(error, "Não foi possível entrar agora. Tente de novo em instantes."));
    }
  }

  return (
    <div className="min-h-screen bg-background flex flex-col overflow-y-scroll">
      <Header />
      <main className="flex-1 flex flex-col items-center justify-center px-4 py-8">
        <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 sm:p-8">
          <header className="mb-6">
            <h1 className="text-2xl font-medium text-foreground">Que bom te ver de novo</h1>
            <p className="mt-1 text-sm text-foreground-muted">
              Entre para ver quanto ainda dá para gastar hoje.
            </p>
          </header>

          {authState.passwordReset && (
            <p role="status" className="mb-5 flex items-start gap-2 rounded-xl border border-success/25 bg-success/10 px-3.5 py-3 text-ui text-foreground">
              <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-success" aria-hidden />
              Senha alterada. Entre com a nova senha.
            </p>
          )}

          <form
            onSubmit={handleSubmit(onSubmit)}
            className="space-y-5"
            noValidate
          >
            <Input
              label="Email"
              type="email"
              placeholder="seu@email.com"
              icon={<Mail />}
              error={errors.username}
              {...register("username")}
            />

            <div>
              <div className="flex items-baseline justify-between mb-2">
                <label className="text-sm font-medium text-foreground-muted">
                  Senha
                </label>
                <Link
                  to="/forgot-password"
                  className="text-sm text-primary hover:text-primary-strong font-medium transition-colors"
                >
                  Esqueceu a senha?
                </Link>
              </div>
              <Input
                label=""
                type="password"
                placeholder="••••••••"
                icon={<Lock />}
                error={errors.password}
                {...register("password")}
              />
            </div>

            <Button
              type="submit"
              isLoading={isSubmitting}
              loadingIcon={<LogIn size={16} />}
              className="w-full mt-4"
            >
              {isSubmitting ? "Entrando..." : "Entrar"}
            </Button>

            {apiError && (
              <p role="alert" className="text-center text-ui text-danger">
                {apiError}
              </p>
            )}

            {hasDevLogin && devLogin && (
              <Button
                type="button"
                variant="secondary"
                className="w-full"
                disabled={isSubmitting}
                onClick={() => void onSubmit(devLogin)}
              >
                Entrar com conta de teste (dev)
              </Button>
            )}

            {hasGoogleAuth && (
              <>
                <div className="flex items-center gap-3 pt-1">
                  <div className="h-px flex-1 bg-border" />
                  <span className="text-xs text-foreground-muted font-medium">
                    ou continue com
                  </span>
                  <div className="h-px flex-1 bg-border" />
                </div>

                <GoogleAuthButton text="signin_with" redirectTo={redirectTo} oneTap />
              </>
            )}
          </form>

          <p className="mt-5 text-center text-ui text-foreground-muted">
            Não possui conta?{" "}
            <Link
              to="/signup"
              state={location.state}
              className="font-medium text-primary hover:text-primary-strong transition-colors"
            >
              Criar conta grátis
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}


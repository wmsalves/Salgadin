import { ArrowLeft, Link2Off, Lock, LogIn } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import { Header } from "../components/Header";
import { Input } from "../components/ui/Input";
import { Button } from "../components/ui/Button";
import { PasswordStrength } from "../components/ui/PasswordStrength";
import {
  resetPasswordSchema,
  type ResetPasswordFormValues,
} from "../lib/schemas";
import { resetPassword, validateResetToken } from "../services/authService";
import { getApiErrorMessage, type AuthLocationState } from "../lib/authRedirect";

type LinkStatus = "checking" | "valid" | "invalid";

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-background flex flex-col overflow-y-scroll">
      <Header />
      <main className="flex-1 flex flex-col items-center justify-center px-4 py-8">
        <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 sm:p-8">{children}</div>
      </main>
    </div>
  );
}

function InvalidLink() {
  return (
    <Shell>
      <span className="grid h-12 w-12 place-items-center rounded-full bg-surface-2 text-foreground-muted">
        <Link2Off size={22} aria-hidden />
      </span>
      <h1 className="mt-5 text-2xl font-medium text-foreground">Este link não vale mais</h1>
      <p className="mt-2 text-sm text-foreground-muted">
        Links de recuperação valem por 1 hora e só podem ser usados uma vez. Peça um novo; leva só alguns segundos.
      </p>
      <Link
        to="/forgot-password"
        className="mt-6 inline-flex min-h-11 w-full items-center justify-center rounded-[var(--radius-control)] bg-gradient-to-r from-[var(--brand-from)] to-[var(--brand-to)] px-4 text-sm font-medium text-[var(--color-on-primary)] ui-pressable"
      >
        Pedir um novo link
      </Link>
      <Link
        to="/login"
        className="mt-4 inline-flex w-full items-center justify-center gap-1.5 text-ui text-foreground-muted transition-colors hover:text-foreground"
      >
        <ArrowLeft size={14} aria-hidden />
        Voltar para o login
      </Link>
    </Shell>
  );
}

export default function ResetPasswordPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token")?.trim() ?? "";
  const [status, setStatus] = useState<LinkStatus>(token ? "checking" : "invalid");
  const [apiError, setApiError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { token, newPassword: "", confirmNewPassword: "" },
  });
  const newPassword = useWatch({ control, name: "newPassword" });

  // Confere o link ao abrir: quem chega com link vencido fica sabendo antes de digitar a senha.
  useEffect(() => {
    if (!token) {
      return;
    }
    let cancelled = false;
    validateResetToken(token)
      .then((valid) => !cancelled && setStatus(valid ? "valid" : "invalid"))
      // Se a checagem falhar (rede, limite), deixa tentar: o envio confere de novo.
      .catch(() => !cancelled && setStatus("valid"));
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function onSubmit(data: ResetPasswordFormValues) {
    setApiError(null);
    try {
      const response = await resetPassword(data);
      const state: AuthLocationState = { passwordReset: true, email: response.email };
      navigate("/login", { replace: true, state });
    } catch (error) {
      const message = getApiErrorMessage(error, "Não foi possível salvar a nova senha agora. Tente de novo em instantes.");
      // Link venceu enquanto a pessoa digitava.
      if (message.includes("expirou")) {
        setStatus("invalid");
        return;
      }
      setApiError(message);
    }
  }

  if (status === "invalid") {
    return <InvalidLink />;
  }

  if (status === "checking") {
    return (
      <Shell>
        <div className="space-y-3" aria-busy="true" aria-label="Conferindo o link">
          <div className="h-7 w-48 animate-pulse rounded-lg bg-surface-2 motion-reduce:animate-none" />
          <div className="h-4 w-full animate-pulse rounded bg-surface-2 motion-reduce:animate-none" />
          <div className="mt-6 h-11 w-full animate-pulse rounded-xl bg-surface-2 motion-reduce:animate-none" />
          <div className="h-11 w-full animate-pulse rounded-xl bg-surface-2 motion-reduce:animate-none" />
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      <header className="mb-6">
        <h1 className="text-2xl font-medium text-foreground">Crie uma senha nova</h1>
        <p className="mt-1 text-sm text-foreground-muted">
          Depois de salvar, é só entrar com ela. A senha antiga deixa de valer.
        </p>
      </header>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
        <input type="hidden" {...register("token")} />

        <div>
          <Input
            label="Nova senha"
            type="password"
            autoComplete="new-password"
            autoFocus
            placeholder="••••••••"
            icon={<Lock />}
            error={errors.newPassword}
            {...register("newPassword")}
          />
          <PasswordStrength password={newPassword} />
        </div>

        <Input
          label="Repita a nova senha"
          type="password"
          autoComplete="new-password"
          placeholder="••••••••"
          icon={<Lock />}
          error={errors.confirmNewPassword}
          {...register("confirmNewPassword")}
        />

        <Button type="submit" isLoading={isSubmitting} loadingIcon={<LogIn size={16} />} className="w-full">
          {isSubmitting ? "Salvando..." : "Salvar nova senha"}
        </Button>

        {apiError && (
          <p role="alert" className="text-center text-ui text-danger">
            {apiError}
          </p>
        )}
      </form>
    </Shell>
  );
}

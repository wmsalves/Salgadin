# Email de recuperação de senha

A API envia dois emails no fluxo "Esqueci a senha":

- **Redefinir sua senha**: para contas com senha. Link `/reset-password?token=...`, válido por 1 hora e de uso único.
- **Como entrar no Salgadin**: para contas criadas só com o Google (sem senha local). Explica que basta usar "Continuar com Google".

A resposta da API é sempre a mesma ("Se o email estiver cadastrado..."), então não dá para descobrir quais emails têm conta nem como ela foi criada.

Os emails saem em HTML com versão em texto puro, via SMTP (`System.Net.Mail`).

## Desenvolvimento

Em `Development` nenhum email é enviado: o link aparece no log da API (`Password reset link generated for user ...`).

## Produção (Render)

Sem estas variáveis a API responde `503` com "A recuperação de senha não está disponível neste ambiente".

| Variável | Exemplo | Observação |
| --- | --- | --- |
| `PasswordReset__BaseUrl` | `https://salgadin.vercel.app` | URL pública do frontend, sem barra final |
| `PasswordReset__FromEmail` | `nao-responda@seudominio.com` | Precisa ser um remetente autorizado no provedor |
| `PasswordReset__FromName` | `Salgadin` | Opcional |
| `PasswordReset__Smtp__Host` | `smtp.resend.com` | |
| `PasswordReset__Smtp__Port` | `587` | |
| `PasswordReset__Smtp__Username` | `resend` | |
| `PasswordReset__Smtp__Password` | *(secret)* | Configure só no painel do Render, nunca no repositório |
| `PasswordReset__Smtp__EnableSsl` | `true` | |

### Opção 1: Resend (recomendado)

1. Crie uma conta em resend.com e verifique um domínio seu (registros DNS SPF/DKIM).
2. Gere uma API key com permissão de envio.
3. Use `Host=smtp.resend.com`, `Port=587`, `Username=resend`, `Password=<API key>`.
4. `FromEmail` precisa ser do domínio verificado.

O plano gratuito cobre com folga o volume de recuperação de senha de um MVP.

### Opção 2: Gmail com senha de app

Serve para começar sem domínio próprio, mas os emails saem como `@gmail.com` e há limite diário de envio.

1. Ative a verificação em duas etapas na conta Google que vai enviar.
2. Em "Senhas de app", gere uma senha para "Email".
3. Use `Host=smtp.gmail.com`, `Port=587`, `Username=<seu Gmail>`, `Password=<senha de app>`, `FromEmail=<seu Gmail>`.

## Como testar em produção

1. Em `/forgot-password`, envie o email de uma conta com senha: deve chegar "Redefinir sua senha".
2. Abra o link: o formulário aparece. Abra o mesmo link de novo depois de redefinir: aparece "Este link não vale mais".
3. Envie o email de uma conta criada com Google: deve chegar "Como entrar no Salgadin".
4. Confira a pasta de spam na primeira vez; com domínio verificado (SPF/DKIM) isso tende a não acontecer.

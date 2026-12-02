# Salgadin — Production Checklist

Este documento transforma a Fase 0 do roadmap em um checklist operacional para validar a produção após cada deploy.

Escopo atual:

- frontend em Vercel
- backend em Render
- banco em Supabase Postgres
- autenticação tradicional + Google Sign-In
- JWT próprio
- EF Core migrations
- health checks
- Open Graph image
- fundação WhatsApp com simulador restrito

Use este checklist imediatamente depois de:

- deploy do frontend
- deploy do backend
- mudança de env vars
- aplicação de migrations

Para detalhes de migrations, startup validation e readiness, consulte também:

- `docs/deployment/database.md`
- `docs/product/product-context.md`
- `docs/product/roadmap.md`

---

## 1. Pré-requisitos antes da validação

Antes de começar a validação pós-deploy, confirme:

- o deploy do frontend terminou sem erro na Vercel
- o deploy do backend terminou sem erro no Render
- o banco de produção correto é o Supabase
- a estratégia de migrations da release atual é conhecida:
  - manual com `dotnet ef database update`
  - ou startup com `Database__ApplyMigrationsOnStartup=true`

Tenha em mãos:

- URL pública do frontend
- URL pública do backend
- acesso ao painel da Vercel
- acesso ao painel da Render
- acesso ao projeto do Supabase
- uma conta de teste válida
- um usuário comum não autorizado para testar o gating do simulador, quando aplicável

---

## 2. Checklist de variáveis de ambiente

### 2.1 Vercel

Confirmar:

- `VITE_API_URL`
- `VITE_GOOGLE_CLIENT_ID` quando Google Sign-In estiver ativo

Normalmente em produção:

- `VITE_ENABLE_WHATSAPP_SIMULATOR` ausente
- ou `VITE_ENABLE_WHATSAPP_SIMULATOR=false`

Observações:

- `VITE_API_URL` deve apontar para a API pública correta da Render
- `VITE_GOOGLE_CLIENT_ID` deve ser compatível com o mesmo client configurado no backend
- não habilitar o simulador WhatsApp no frontend para uso público comum

### 2.2 Render

Confirmar:

- `SUPABASE_DB_CONNECTION`
- `Jwt__Key`
- `ASPNETCORE_ENVIRONMENT=Production`
- `CORS_ORIGINS`
- `Authentication__Google__ClientId` quando Google Sign-In estiver ativo
- `Database__ApplyMigrationsOnStartup`
- `Database__ValidateSchemaOnStartup`
- `PasswordReset__BaseUrl`
- `PasswordReset__FromEmail`
- `PasswordReset__FromName`
- `PasswordReset__Smtp__Host`
- `PasswordReset__Smtp__Port`
- `PasswordReset__Smtp__Username`
- `PasswordReset__Smtp__Password`
- `PasswordReset__Smtp__EnableSsl`

Somente para cenários controlados:

- `WhatsApp__EnableSimulationEndpoint`
- `WhatsApp__SimulatorAllowedEmails`

WhatsApp real (Meta Cloud API), só quando for ativar — ver `docs/integrations/whatsapp.md`:

- `WhatsApp__Enabled`
- `WhatsApp__PublicNumber`
- `WhatsApp__Meta__PhoneNumberId`
- `WhatsApp__Meta__AccessToken`
- `WhatsApp__Meta__AppSecret`
- `WhatsApp__Meta__VerifyToken`

Observações:

- `SUPABASE_DB_CONNECTION` deve apontar para Supabase, não Neon
- `Jwt__Key` deve ser longo o bastante para HS512
- `CORS_ORIGINS` deve incluir o domínio final da Vercel
- `PasswordReset__BaseUrl` deve apontar para a URL pública do frontend, sem barra final
- sem configuração válida de password reset fora de `Development`, a API deve responder indisponibilidade controlada no fluxo de recuperação
- se `WhatsApp__EnableSimulationEndpoint` estiver ativo fora de Development, a allowlist deve existir e ser restrita

---

## 3. Checklist de banco / Supabase

### 3.1 Confirmar que Render aponta para Supabase

No painel da Render, valide a connection string configurada.

O host deve ser do Supabase, por exemplo:

- `aws-1-us-west-2.pooler.supabase.com`
- ou o host PostgreSQL do Supabase correspondente ao projeto

Não aceitar:

- host legado de Neon
- string antiga reaproveitada por engano

### 3.2 Validar `__EFMigrationsHistory`

Rodar no SQL editor do Supabase:

```sql
select *
from public."__EFMigrationsHistory"
order by "MigrationId";
```

Confirmar a presença das migrations atuais:

- `20260323031243_InitialPostgres`
- `20260328001621_AddIncomeEntity`
- `20260328005237_AddUserFullName`
- `20260401123923_AddNotifications`
- `20260501194240_AddUserPhoneNumber`
- `20260501204442_AddGoogleAuthFields`
- `20260505230214_AddWhatsAppIntegrationFoundation`
- `20260509004431_AddPasswordRecovery`
- `20260614194848_AddRecurringSchedules`
- `20261201131331_AddWhatsAppVerification`

### 3.3 Confirmar schema esperado

Rodar:

```sql
select table_name
from information_schema.tables
where table_schema = 'public'
order by table_name;
```

Confirmar pelo menos as tabelas principais:

- `Users`
- `Categories`
- `Subcategories`
- `Expenses`
- `Incomes`
- `BudgetGoals`
- `NotificationPreferences`
- `Notifications`
- `PasswordResetTokens`
- `UserWhatsAppAccounts`
- `WhatsAppLinkCodes`
- `WhatsAppProcessedMessages`

### 3.4 Confirmar que não há migrations pendentes

Validar de acordo com a estratégia da release:

#### Se a estratégia é manual

- `dotnet ef database update` foi executado antes do deploy
- a API subiu sem erro de migration pendente

#### Se a estratégia é automática no startup

- logs da Render mostram aplicação bem-sucedida das migrations
- a API sobe completamente depois da aplicação

Importante:

- `/health/ready` não substitui essa validação
- conectividade com banco não significa schema correto

---

## 4. Checklist de backend

### 4.1 Health checks

Validar:

- `GET /health`
- `GET /health/live`
- `GET /health/ready`

Esperado:

- `/health` retorna `200`
- `/health/live` retorna `200`
- `/health/ready` retorna `200` quando o banco está acessível

Importante:

- `/health/ready` verifica conectividade com PostgreSQL
- `/health/ready` não garante ausência de migrations pendentes

### 4.2 Swagger

Em produção:

- Swagger não deve estar disponível publicamente

Validar:

- acesso ao endpoint `/swagger`

Esperado:

- não exposto em `Production`

### 4.3 Autenticação

Validar:

- `POST /api/auth/register` funciona
- `POST /api/auth/login` funciona
- `POST /api/auth/google` funciona quando configurado
- `POST /api/auth/forgot-password` retorna mensagem genérica
- `POST /api/auth/reset-password` funciona com token válido e devolve o email da conta
- `POST /api/auth/reset-password/validate` responde `{ "valid": true|false }` sem consumir o token
- `GET /api/auth/me` exige JWT válido

### 4.4 Recuperação de senha em produção

Validar:

- uma conta tradicional recebe o fluxo de recuperação normalmente
- uma conta Google sem senha local não recebe token: recebe um email explicando que deve entrar com o Google
- token expirado falha
- token inválido falha
- token já usado falha
- em ambiente sem SMTP configurado, o recurso retorna indisponibilidade controlada

Esperado:

- `forgot-password` nunca revela se o email existe
- `reset-password` só aceita token válido, dentro da janela de expiração e ainda não usado
- sem SMTP e `PasswordReset__BaseUrl` fora de `Development`, a API responde indisponibilidade clara do recurso
- com SMTP configurado, o email é enviado em HTML (com versão em texto) e link público para `/reset-password?token=...`
- configuração de SMTP: ver `docs/deployment/email.md`

### 4.5 Endpoints sensíveis protegidos

Validar que continuam exigindo autenticação:

- `/api/expense`
- `/api/category`
- `/api/goals`
- `/api/notifications`
- `/api/reports`
- `/api/whatsapp/status`
- `/api/whatsapp/link-code`

Esperado:

- usuário sem token não acessa dados
- usuário autenticado acessa apenas os próprios dados

### 4.6 Simulador WhatsApp fora de Development

Validar comportamento em produção comum:

- um usuário comum não autorizado não consegue usar `POST /api/dev/whatsapp/simulate`

Esperado:

- se o endpoint estiver desabilitado: `404`
- se o endpoint estiver habilitado fora de Development:
  - usuário não autenticado: `401`
  - usuário autenticado mas não autorizado: `403`

Esse teste é importante para garantir que esconder a UI no frontend não é a única proteção.

---

## 5. Checklist de frontend

### 5.1 Landing page

Validar:

- home pública carrega
- hero renderiza corretamente
- CTAs principais aparecem
- seções de benefícios, como funciona, pricing e FAQ carregam
- pricing mostra `Free` e `Pro em breve`
- WhatsApp é comunicado como futuro/desenvolvimento, não como feature pública já ativa

### 5.2 Rotas públicas

Testar acesso direto em nova aba:

- `/`
- `/login`
- `/signup`
- `/forgot-password`
- `/terms`
- `/privacy`

Esperado:

- todas carregam via SPA
- sem `404: NOT_FOUND` da Vercel

### 5.3 Login tradicional

Validar:

- cadastro de usuário teste
- login com email/senha
- mensagem de erro segura para credencial inválida

### 5.4 Recuperação de senha

Validar:

- `/forgot-password` abre sem depender de autenticação
- envio de email inexistente mostra feedback genérico
- envio de email válido mostra feedback genérico equivalente
- o link de recuperação aponta para `/reset-password?token=...`
- depois de enviar, aparece "Confira seu email" com o email digitado e o botão "Reenviar" liberado só após 60 s
- `/reset-password` confere o link ao abrir: link vencido/usado mostra "Este link não vale mais" antes do formulário
- redefinição com token válido leva ao login com o email preenchido e o aviso "Senha alterada"

Se o ambiente estiver sem SMTP configurado de propósito:

- `forgot-password` deve falhar de forma controlada
- a UI deve mostrar erro claro, sem stack trace nem detalhe interno

### 5.5 Google Sign-In

Se habilitado:

- botão aparece (estilo claro, largura dos campos)
- no login, o One Tap ("Continuar como...") aparece para quem já está logado no Google
- fluxo do Google conclui corretamente
- usuário volta para a página que tentou abrir (ex.: `/dashboard?registrar=1` do atalho do app) ou cai no dashboard
- erros da API (email não verificado, conta ligada a outro Google) aparecem com a mensagem real
- a origem do frontend está em "Authorized JavaScript origins" do Client ID no Google Cloud

### 5.6 Dashboard

Após login:

- `/dashboard` abre
- não aparece erro 500
- KPIs carregam
- gráfico de fluxo de caixa aparece ou mostra empty state coerente
- card de insights aparece quando há dados
- alertas/metas aparecem de forma coerente

### 5.7 Profile / Settings

Validar:

- `/perfil` abre
- dados de perfil carregam
- seção de segurança carrega
- seção de preferências carrega
- seção de WhatsApp carrega
- exportação de despesas está visível
- exportação de rendas está visível

### 5.8 Open Graph image

Validar:

- `/og-image.png` abre diretamente
- o arquivo existe publicamente na Vercel
- a página usa PNG nas meta tags sociais

### 5.9 Simulador WhatsApp no frontend

Para usuário comum em produção:

- o painel do simulador não deve aparecer
- campos técnicos como `from`, `messageId` e mensagem simulada não devem estar visíveis

---

## 6. Smoke test manual

Executar pelo menos este fluxo após o deploy:

1. abrir a landing pública
2. abrir `/terms`
3. abrir `/privacy`
4. criar um usuário teste
5. fazer login
6. confirmar que o dashboard abre
7. fazer logout
8. abrir `/forgot-password` e solicitar recuperação para a conta teste
9. confirmar recebimento do email ou evidência operacional equivalente do link
10. abrir o link `/reset-password?token=...`
11. redefinir a senha
12. confirmar que token reaproveitado não funciona
13. fazer login com a nova senha
14. adicionar uma renda
15. adicionar uma despesa
16. verificar se o dashboard atualiza
17. criar uma meta
18. acessar relatórios
19. exportar CSV de despesas
20. exportar CSV de rendas
21. acessar Profile/Settings
22. fazer logout
23. fazer login novamente
24. confirmar que os dados continuam acessíveis corretamente

Se Google Sign-In estiver ativo, complementar:

25. testar login com Google em uma conta de teste

---

## 7. Troubleshooting

### 7.1 Dashboard retorna 500

Verificar:

- logs da Render
- `/health/ready`
- connection string em `SUPABASE_DB_CONNECTION`
- migrations aplicadas
- erro de datas UTC em endpoints de despesas, se houver regressão

### 7.2 Google Sign-In inválido

Verificar:

- `VITE_GOOGLE_CLIENT_ID` na Vercel
- `Authentication__Google__ClientId` na Render
- se ambos apontam para o mesmo client correto
- se o domínio/origem está configurado corretamente no Google

### 7.3 Migration pendente

Sintomas típicos:

- startup falha
- tabela não existe
- logs mostram pending migrations

Verificar:

- `__EFMigrationsHistory`
- estratégia da release (`manual` ou `startup`)
- logs da Render

### 7.4 Frontend chamando API errada

Sintomas típicos:

- login falha sem razão aparente
- dashboard vazio por erro de rede
- CORS inesperado

Verificar:

- `VITE_API_URL`
- se a URL aponta para a API correta da Render
- se não ficou apontando para localhost ou API antiga

### 7.5 CORS

Sintomas típicos:

- requests bloqueados no browser
- preflight falhando

Verificar:

- `CORS_ORIGINS` na Render
- domínio exato da Vercel
- se há ambiente preview/domínio alternativo sendo usado

### 7.6 Recuperação de senha indisponível em Production

Sintomas típicos:

- `POST /api/auth/forgot-password` retorna indisponibilidade
- nenhum email é enviado em produção
- o fluxo funciona em `Development`, mas não no ambiente publicado

Verificar:

- `PasswordReset__BaseUrl`
- `PasswordReset__FromEmail`
- `PasswordReset__Smtp__Host`
- `PasswordReset__Smtp__Port`
- `PasswordReset__Smtp__Username`
- `PasswordReset__Smtp__Password`
- `PasswordReset__Smtp__EnableSsl`
- se o provedor SMTP aceita conexões da Render

Observação:

- em `Development`, a API registra o link de reset no log
- fora de `Development`, isso não substitui configuração real de envio

### 7.7 Token antigo no localStorage

Sintomas típicos:

- UI logada mas backend responde `401`
- comportamento inconsistente após mudança de auth/config

Ação:

- limpar storage local
- fazer login novamente

### 7.8 Render usando banco errado

Sintomas típicos:

- deploy sobe, mas dados somem
- tabelas parecem faltar
- usuário enxerga ambiente “zerado”

Verificar:

- host do `SUPABASE_DB_CONNECTION`
- projeto correto no Supabase
- `__EFMigrationsHistory`
- presença dos dados esperados

---

## 8. Critério final de sign-off

Um deploy só deve ser considerado saudável quando:

- frontend carrega corretamente
- `/terms` e `/privacy` funcionam
- login tradicional funciona
- recuperação de senha funciona ou está explicitamente desabilitada por decisão operacional conhecida
- Google Sign-In funciona, se ativo
- dashboard abre após login
- Profile/Settings carrega
- `/health`, `/health/live` e `/health/ready` respondem como esperado
- schema no Supabase está confirmado
- Render aponta para Supabase, não Neon
- Swagger não está exposto em `Production`
- simulador WhatsApp não aparece para usuário comum
- um usuário comum não autorizado não consegue usar o simulador WhatsApp fora de Development
- smoke test manual principal foi concluído

# Plano: WhatsApp real (Meta WhatsApp Cloud API)

Status: **fase 1 implementada** (webhook, assinatura, vínculo seguro e registro com resposta simples). Fases 2 a 5 pendentes.
Base existente: [whatsapp.md](whatsapp.md) (parser, vínculo por código, idempotência e simulador).

## 1. Objetivo

Registrar pequenos gastos mandando uma mensagem para o número do Salgadin no WhatsApp:

```txt
Você:      café 7,50
Salgadin:  ☕ Café registrado: R$ 7,50 (Alimentação).
           É o 14º café do mês: R$ 105 até agora, ~R$ 1.260/ano nesse ritmo.
           Hoje ainda dá para gastar R$ 38.
```

O diferencial em relação aos bots de WhatsApp do mercado é a resposta: além de confirmar, o Salgadin mostra o
**efeito coxinha** daquele hábito e o **quanto ainda dá para gastar hoje**, que já existem no app.

### Fora do escopo desta entrega

- Twilio ou outros provedores (só Meta Cloud API, direto).
- Áudio, foto de nota e IA generativa.
- Mensagens iniciadas pelo Salgadin (resumo semanal, alertas). Ficam para uma fase posterior porque exigem templates aprovados e são cobradas.
- Grupos do WhatsApp.

## 2. O que já existe e o que muda

| Peça | Hoje | Muda para |
| --- | --- | --- |
| Parser de mensagem | `WhatsAppExpenseMessageParser` | Mantido. O registro passa a usar o mesmo fluxo do registro rápido do app (`QuickExpenseService`), que também entende "ontem" e aprende a categoria pelo histórico. |
| Vínculo telefone ↔ conta | `POST /api/whatsapp/link-code` **ativa o telefone do perfil na hora** | O vínculo só é ativado quando o **código chega pelo próprio WhatsApp** daquele número (ver seção 4). |
| Idempotência | `WhatsAppProcessedMessages.ProviderMessageId` | Mantida; ganha `ExpenseId` para permitir "apagar último". |
| Entrada | `POST /api/dev/whatsapp/simulate` | Novo webhook público e assinado: `GET/POST /api/whatsapp/webhook`. O simulador continua para desenvolvimento. |
| Saída | Só retorno HTTP do simulador | Novo `IWhatsAppSender` com implementação Meta (Graph API) e uma falsa para dev/testes. |

## 3. Arquitetura

```txt
WhatsApp do usuário
   │  mensagem
   ▼
Meta Cloud API ──POST (assinado)──► /api/whatsapp/webhook  (Render)
                                         │ 1. valida X-Hub-Signature-256 no corpo bruto
                                         │ 2. ignora o que não é mensagem de texto 1:1
                                         │ 3. idempotência por message id
                                         │ 4. roteia: código de vínculo | comando | gasto
                                         ▼
                                   WhatsAppInboundService
                                         │ usa QuickExpenseService / habits / resumo do dia
                                         ▼
                                   IWhatsAppSender ──POST──► graph.facebook.com/{versão}/{phone-number-id}/messages
```

- **Webhook GET** (verificação): responde `hub.challenge` quando `hub.mode=subscribe` e `hub.verify_token` confere.
- **Webhook POST**: valida a assinatura HMAC-SHA256 do **corpo bruto** com o App Secret (comparação em tempo constante). Sem assinatura válida: `401` e nada é processado.
- **Responder rápido**: a Meta reenvia o webhook se não receber `200`. No MVP (uma instância no Render) o processamento é feito em linha, pois leva milissegundos; a idempotência protege contra reenvios. Se crescer, mover para uma fila (`Channel` + `BackgroundService`).
- **Marcar como lida + "digitando..."** ao receber, para a resposta parecer imediata.
- **Status de entrega** (`statuses`) são recebidos e ignorados no MVP.

## 4. Vínculo seguro do número

O número que chega no webhook vem da Meta, então ele prova quem mandou. O fluxo fica:

1. Em **Conta → WhatsApp**, a pessoa toca em **Conectar WhatsApp**.
2. A API gera um código (`SALGADIN-482913`, 15 min, uso único) **sem ativar nada**.
3. O app abre `https://wa.me/<número do Salgadin>?text=SALGADIN-482913` (no computador, mostra um QR code com o mesmo link).
4. A pessoa só toca em **Enviar** no WhatsApp.
5. O webhook recebe o código vindo do número X, confere validade e ativa o vínculo **X ↔ conta**.
6. O app, que estava consultando `GET /api/whatsapp/status`, mostra "Conectado".

Consequências:

- O telefone do perfil deixa de ser obrigatório para conectar.
- Ninguém consegue ligar o número de outra pessoa à própria conta (hoje, em tese, bastaria digitar o número no perfil).
- Se o número já estava ligado a outra conta, o vínculo antigo é desativado e o dono antigo deixa de receber respostas.

## 5. O que a pessoa pode mandar

| Mensagem | Resposta |
| --- | --- |
| `café 7,50`, `uber 23,40 ontem`, `gastei 50 no mercado` | Confirma o gasto, mostra o efeito coxinha do hábito (se houver) e o "pode gastar hoje". |
| `hoje` / `resumo` | Total do dia, quantidade de lançamentos e o "pode gastar hoje". |
| `quanto posso gastar?` | O valor por dia até o fim do mês. |
| `apagar último` | Pede confirmação ("Apagar Café R$ 7,50? Responda SIM") e apaga só o último gasto criado **pelo WhatsApp**. |
| `ajuda` | Exemplos curtos. |
| `sair` | Desconecta o número (o mesmo que o botão no app). |
| Texto não entendido | "Não entendi. Tente assim: café 7,50" (sem registrar nada). |
| Áudio, foto, figurinha | "Por enquanto eu só entendo texto. Ex.: café 7,50". |
| Número não conectado | Uma explicação curta de como conectar pelo app, no máximo uma vez a cada 24 h por número. |

Tom das respostas: curto, amigável e sem excesso de emoji (um por mensagem, no máximo), seguindo o `AGENTS.md`.

## 6. Mudanças técnicas

### Backend

- `WhatsAppWebhookController`: `GET` (verificação) e `POST` (mensagens), sem JWT, com assinatura obrigatória, `[EnableRateLimiting]` próprio e leitura do corpo bruto.
- `WhatsAppInboundService`: roteamento (código → comando → gasto), idempotência, respostas.
- `QuickExpenseService`: extrair a criação para um método que receba `userId` (hoje lê do JWT), reutilizado pelo app e pelo WhatsApp.
- `IWhatsAppSender` + `MetaWhatsAppSender` (`HttpClient` tipado, versão da Graph API configurável) + `FakeWhatsAppSender` (dev/testes, só loga).
- `WhatsAppIntegrationService.GenerateLinkCodeAsync`: deixa de ativar a conta; nova confirmação pelo webhook.
- **Migration nova** (EF Core):
  - `UserWhatsAppAccounts`: `VerifiedAt` (data em que o código foi confirmado).
  - `WhatsAppProcessedMessages`: `ExpenseId` (nullable) para "apagar último".
  - `WhatsAppLinkCodes`: índice único em `Code`.
- **Testes** (xUnit): assinatura válida/inválida, verificação do GET, código de vínculo (válido, expirado, usado, outro número), idempotência, cada comando, número não conectado, mensagem não textual.

### Frontend

- Card **WhatsApp** em Conta, com estados: não conectado → aguardando a mensagem (consulta o status a cada 3 s por até 15 min) → conectado (número mascarado, "Desconectar", exemplos de mensagens).
- QR code no computador (biblioteca pequena, ou gerado no backend como SVG para evitar dependência).
- Página de **Privacidade**: informar que mensagens enviadas ao número do Salgadin passam pela Meta.
- Depois: menção na landing ("Registre pelo WhatsApp").

### Configuração (Render, nunca no repositório)

| Variável | Para quê |
| --- | --- |
| `WhatsApp__Enabled` | Liga/desliga o webhook (desligado por padrão). |
| `WhatsApp__Meta__PhoneNumberId` | ID do número no painel da Meta. |
| `WhatsApp__Meta__AccessToken` | Token permanente de um *System User* (secret). |
| `WhatsApp__Meta__AppSecret` | Valida a assinatura do webhook (secret). |
| `WhatsApp__Meta__VerifyToken` | Texto combinado para a verificação do webhook (secret). |
| `WhatsApp__Meta__GraphApiVersion` | Ex.: `v25.0`. |
| `VITE_WHATSAPP_NUMBER` (Vercel) | Número público usado no link `wa.me`. |

### Segurança e privacidade

- Não logar texto das mensagens, tokens, nem o número completo (mascarar: `+55 31 9••••-1234`).
- Limite por número (ex.: 30 mensagens/min) para evitar abuso e custo.
- Só processar mensagens 1:1 do tipo `text`; ignorar grupos.
- Cada mensagem só age na conta ligada ao número que a enviou.

## 7. Custos (confirmar no painel da Meta antes de ativar)

- Respostas a mensagens do usuário dentro da janela de 24 h (mensagens de serviço) não são cobradas pela tabela publicada pela Meta. Como todo o fluxo deste plano é **iniciado pelo usuário**, o custo esperado do MVP é zero.
- Mensagens iniciadas pelo Salgadin (resumo semanal, alertas) usam templates e são cobradas por mensagem; para o Brasil, as tabelas de 2026 mostram valores abaixo de US$ 0,01 por mensagem utilitária. Fontes de terceiros apontam mudanças de cobrança a partir de outubro de 2026, então conferir a página oficial antes da fase 5.
- Desde julho de 2026 a Meta permite cobrança em BRL para contas no Brasil.

## 8. Fases (uma PR por fase)

| Fase | Entrega | Depende de você |
| --- | --- | --- |
| **1. Webhook e vínculo seguro** | Webhook assinado, sender Meta/falso, vínculo por código, registro de gasto com resposta simples, migration e testes. Atrás de `WhatsApp__Enabled`. | App criado na Meta (dá para usar o **número de teste gratuito** da Meta, que envia para até 5 números cadastrados). |
| **2. Respostas com cara de Salgadin** | Efeito coxinha e "pode gastar hoje" na confirmação; comandos `hoje`, `quanto posso gastar?`, `apagar último`, `ajuda`, `sair`. | — |
| **3. App** | Card de conexão em Conta (link `wa.me` + QR), status ao vivo, privacidade atualizada. | — |
| **4. Produção** | Número próprio, verificação do negócio, variáveis no Render/Vercel, checklist de testes. | Meta Business verificada e um número dedicado. |
| **5. Depois (opcional)** | Resumo semanal (template, opt-in), áudio. | Aprovação de template; custo por mensagem. |

Para testar o webhook localmente é preciso uma URL HTTPS pública (ex.: túnel com `cloudflared`) ou usar um ambiente de staging no Render.

## 9. O que você precisa providenciar

1. Uma conta em **Meta for Developers** e um app do tipo *Business* com o produto **WhatsApp**.
2. No início, só isso: o painel já fornece um número de teste e um token temporário para a fase 1.
3. Para produção (fase 4): **Meta Business** verificada, um **número de telefone** que não esteja em uso no WhatsApp comum, e um **System User** com token permanente.

## 10. Riscos

- **Aprovação da Meta**: a verificação do negócio pode levar dias. As fases 1–3 não dependem dela.
- **Mudança de preços**: o MVP só responde ao usuário, o que reduz a exposição a custos.
- **Mudança de comportamento do vínculo**: quem usa o simulador hoje precisará gerar um código novo e enviá-lo; o simulador ganha um modo para simular o envio do código.
- **Webhook público**: protegido por assinatura, limite de taxa e flag de ativação.

## Fontes

- Meta, preços da plataforma: https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing
- Meta, criação de endpoint de webhook: https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/create-webhook-endpoint
- Meta, indicador de digitação e leitura: https://developers.facebook.com/documentation/business-messaging/whatsapp/typing-indicators/
- Hookdeck, verificação de assinatura: https://hookdeck.com/webhooks/whatsapp/verify
- Zenvia, mudanças de cobrança em 2026: https://zenvia.movidesk.com/kb/en/article/600343/frequently-asked-questions-new-whatsapp-business-pricing-rules-2
- ManyChat, tabela de preços 2026: https://help.manychat.com/hc/en-us/articles/14281380243740

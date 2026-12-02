# WhatsApp Integration Foundation

This document describes the WhatsApp integration for Salgadin.

- **Phase 1 (implemented):** real Meta WhatsApp Cloud API webhook (`/api/whatsapp/webhook`), signature validation, secure phone linking by code and expense creation with a reply. It is off until `WhatsApp__Enabled=true`.
- The roadmap for the next phases is in [whatsapp-cloud-api-plan.md](whatsapp-cloud-api-plan.md).
- Twilio is not supported.

The simulator is an internal testing tool. It goes through the same flow as the real webhook but does not send real messages.

## Goal

Allow a user to register small daily expenses from messages such as:

- `Adicionar 50 em almoço`
- `Adicionar 50 reais em almoço`
- `Gastei 25 com Uber`
- `Paguei 120 no mercado`
- `50 café`
- `Mercado 89,90`

## Data model

The EF Core migrations create:

- `UserWhatsAppAccounts`
  - links a Salgadin user to a normalized phone number.
  - `VerifiedAt`: when the link code arrived from that phone. Only verified, active links can register expenses.
  - `WhatsAppId`: the raw `wa_id` sent by Meta (used as the reply destination).
- `WhatsAppLinkCodes`
  - stores temporary connection codes such as `SALGADIN-482913`.
- `WhatsAppProcessedMessages`
  - stores provider message IDs for idempotency.
  - `ExpenseId`: expense created by that message, if any.

EF Core migrations remain the source of truth for this schema.

## Authenticated user endpoints

All endpoints below require the normal Salgadin JWT.

### Generate link code

```http
POST /api/whatsapp/link-code
Authorization: Bearer <token>
```

Response:

```json
{
  "code": "SALGADIN-482913",
  "expiresAt": "2026-05-05T23:15:00Z",
  "whatsAppNumber": "5531300000000"
}
```

Behavior:

- generating a code **does not connect anything**;
- the user sends the code from WhatsApp (the app opens `https://wa.me/<whatsAppNumber>?text=<code>`);
- the webhook receives the code from phone X and links X to the account: Meta tells us who sent it, so this proves ownership of the number;
- a phone can be linked to one account, and an account to one phone: linking moves it;
- the code expires in 15 minutes, is single use, and generating a new one expires the previous one;
- a phone number in Profile is no longer required;
- `whatsAppNumber` comes from `WhatsApp__PublicNumber` and is `null` while not configured.

### Check status

```http
GET /api/whatsapp/status
Authorization: Bearer <token>
```

Response:

```json
{
  "connected": true,
  "phoneNumber": "+5531999999999"
}
```

### Disconnect

```http
DELETE /api/whatsapp/disconnect
Authorization: Bearer <token>
```

This deactivates the active WhatsApp link for the authenticated user.

## Local simulation endpoint

The simulation endpoint is available only in `Development` by default.

It can be explicitly enabled outside Development with:

```text
WhatsApp__EnableSimulationEndpoint=true
```

Outside Development, enabling the endpoint is not enough. The caller must also be authenticated with the normal Salgadin JWT and the authenticated email must be present in:

```text
WhatsApp__SimulatorAllowedEmails=email1@example.com,email2@example.com
```

Use this only for controlled testing. Do not expose broad access in production.

Frontend visibility is controlled separately:

```text
VITE_ENABLE_WHATSAPP_SIMULATOR=true
```

For production or staging tests, all three settings must be coherent:

- `VITE_ENABLE_WHATSAPP_SIMULATOR=true` shows the panel in the frontend.
- `WhatsApp__EnableSimulationEndpoint=true` enables the backend endpoint outside Development.
- `WhatsApp__SimulatorAllowedEmails=...` defines which authenticated users can call it.

The allowed email list is backend-only and must not be exposed to the frontend.
The backend controller uses manual authorization checks for this endpoint, so the environment flag and allowlist must remain aligned with tests and documentation.

### Simulate incoming message

```http
POST /api/dev/whatsapp/simulate
Content-Type: application/json

{
  "from": "+5531999999999",
  "text": "Adicionar 50 em almoço",
  "messageId": "test-001"
}
```

Success response:

```json
{
  "reply": "Despesa adicionada: R$ 50,00 em almoço."
}
```

Duplicate message response:

```json
{
  "reply": "Mensagem ja processada. Nenhuma despesa duplicada foi criada."
}
```

Unlinked phone response:

```json
{
  "reply": "Este telefone ainda nao esta conectado ao Salgadin."
}
```

Unauthorized simulator user response:

```http
403 Forbidden
```

The frontend should show a friendly message such as:

```text
Seu usuário não está autorizado a usar o simulador WhatsApp neste ambiente.
```

Other common environment responses:

- `401 Unauthorized`
  - authenticated session is required outside Development
- `404 Not Found`
  - simulation endpoint is not enabled in the current environment

## Real webhook (Meta Cloud API)

```http
GET  /api/whatsapp/webhook   # Meta verification (hub.mode, hub.verify_token, hub.challenge)
POST /api/whatsapp/webhook   # incoming messages, signed with X-Hub-Signature-256
```

- Both return `404` unless `WhatsApp__Enabled=true`.
- `POST` validates `X-Hub-Signature-256` (HMAC-SHA256 of the raw body with the App Secret, constant-time compare). Invalid signature: `401`, nothing is processed.
- Only `messages` changes for the configured `phone_number_id` are handled; delivery statuses are ignored.
- Text messages are marked as read (with typing indicator) and answered. Non-text messages get "Por enquanto eu só entendo texto".
- Unlinked numbers get the connection instructions at most once per 24 h (per API instance).
- Rate limit: `WhatsAppWebhookPolicy`, 300 requests/min.

Message handling (`WhatsAppInboundService`, shared with the simulator):

| Message | Result |
| --- | --- |
| Contains `SALGADIN-123456` | Confirms the link code, or explains that it expired/was used. |
| Anything else, from a linked phone | Creates the expense with the same logic as the in-app quick entry (`QuickExpenseService`: "ontem", category learned from history) and replies `Pronto! Café registrado: R$ 7,50 em Alimentação.` |
| Not understood | Explains and shows an example. Nothing is created. |
| From an unlinked phone | Connection instructions. |

### Configuration

| Variable | Purpose |
| --- | --- |
| `WhatsApp__Enabled` | Turns the webhook on (`false` by default). |
| `WhatsApp__PublicNumber` | Salgadin's WhatsApp number, used for the `wa.me` link. |
| `WhatsApp__Meta__PhoneNumberId` | Phone number ID from the Meta app. |
| `WhatsApp__Meta__AccessToken` | Access token (secret). Temporary token for tests; System User token for production. |
| `WhatsApp__Meta__AppSecret` | App Secret, validates webhook signatures (secret). |
| `WhatsApp__Meta__VerifyToken` | Any random string, also typed in the Meta webhook settings (secret). |
| `WhatsApp__Meta__GraphApiVersion` | Default `v25.0`. |

Without `PhoneNumberId` and `AccessToken`, replies are only logged (`LoggingWhatsAppSender`), which is what local development uses.

### Connecting a Meta test number (phase 1)

1. In Meta for Developers, create an app of type **Business** and add the **WhatsApp** product.
2. In **WhatsApp → API Setup**, note the test number's **Phone number ID**, generate a temporary access token and add your own phone as a test recipient.
3. In **App settings → Basic**, copy the **App Secret**.
4. Configure the API (Render or local) with the variables above and `WhatsApp__Enabled=true`.
5. In **WhatsApp → Configuration → Webhook**, set the callback URL to `https://<api>/api/whatsapp/webhook`, the same verify token, click **Verify and save**, and subscribe to the **messages** field.
6. In the app, go to Conta → WhatsApp → Conectar and send the code from your phone.

The webhook needs a public HTTPS URL. Use the Render API, or a tunnel (for example `cloudflared tunnel --url http://localhost:5297`) for local tests.

## Parser behavior

The parser extracts:

- `amount`
- `description`
- `inferredCategoryName`
- `date`, using current UTC time

Supported amount formats:

- `50`
- `89,90`
- `89.90`

Ignored words:

- `adicionar`
- `gastei`
- `paguei`
- `reais`
- `real`
- `em`
- `com`
- `no`
- `na`

Category inference:

- `Alimentacao`: almoço, jantar, café, lanche, mercado, padaria, ifood, restaurante
- `Transporte`: uber, ônibus, gasolina, transporte, estacionamento
- `Lazer`: cinema, netflix, show, jogo
- `Outros`: fallback

The service tries to find a matching user category by name. If the inferred category does not exist, it tries `Outros` or `Other`. It does not create categories automatically.

## Idempotency

`messageId` is stored in `WhatsAppProcessedMessages.ProviderMessageId`.

If the same message ID is received again, the service returns a duplicate response and does not create another expense.

## Local test flow

1. Start the API in Development.
2. Log in normally.
3. Generate a link code:

```powershell
Invoke-RestMethod `
  -Method Post `
  -Uri http://localhost:5297/api/whatsapp/link-code `
  -Headers @{ Authorization = "Bearer <token>" }
```

4. Simulate the user sending the code from their phone (this links the phone):

```powershell
Invoke-RestMethod `
  -Method Post `
  -Uri http://localhost:5297/api/dev/whatsapp/simulate `
  -ContentType "application/json" `
  -Body '{"from":"+5531999999999","text":"SALGADIN-482913","messageId":"test-000"}'
```

5. Simulate an expense message from the same phone:

```powershell
Invoke-RestMethod `
  -Method Post `
  -Uri http://localhost:5297/api/dev/whatsapp/simulate `
  -ContentType "application/json" `
  -Body '{"from":"+5531999999999","text":"café 7,50","messageId":"test-001"}'
```

Links created before phase 1 have no `VerifiedAt` and show as disconnected until the code is sent again.

## Next phases

See [whatsapp-cloud-api-plan.md](whatsapp-cloud-api-plan.md): phase 2 (coxinha-effect replies and commands), phase 3 (connection card with QR code), phase 4 (production number).

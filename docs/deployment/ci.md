# CI (GitHub Actions)

Workflow: [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml).

## Quando roda

- Em toda pull request para `master`.
- Em todo push na `master` (inclusive merges).
- Manualmente, em **Actions → CI → Run workflow**.

Um push novo na mesma PR cancela a execução anterior.

## O que roda

| Job | Passos | Equivalente local |
| --- | --- | --- |
| **API (.NET build e testes)** | `dotnet restore`, `dotnet build -c Release`, `dotnet test -c Release` | `dotnet build .\Salgadin.sln` e `dotnet test .\Salgadin.sln` |
| **Web (lint e build)** | `npm ci`, `npm run lint`, `npm run build` | dentro de `Salgadin-web`: `npm run lint` e `npm run build` |

- Os testes usam EF Core InMemory: o CI **não precisa de segredos** nem acessa o Supabase.
- O resultado dos testes (`.trx`) fica disponível por 7 dias em **Artifacts** de cada execução.
- Versões: .NET `9.0.x` e Node `24`.

## Tornar o CI obrigatório para merge (recomendado)

No GitHub: **Settings → Branches → Add branch ruleset** (ou *branch protection rule*) para `master`:

1. Marque **Require status checks to pass**.
2. Adicione os checks **API (.NET build e testes)** e **Web (lint e build)**.
3. Opcional: **Require branches to be up to date before merging**.

Assim nenhuma PR com teste quebrado ou build falhando entra na `master`.

## Relação com o deploy

O CI não faz deploy. A Vercel publica o front sozinha a partir da `master`; o Render publica a API quando o deploy automático está ligado (ou por **Manual Deploy**). Ver [production-checklist.md](production-checklist.md).

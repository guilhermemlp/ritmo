# Ritmo

Diário curto de sono, energia, humor e episódios, para observar o próprio ritmo ao longo do tempo. É um app web instalável (PWA), em português, que funciona offline. Os dados ficam no aparelho. Com uma **conta opcional** (e-mail e senha), tudo o que você registra também fica salvo nela e aparece em qualquer aparelho em que você entrar; o login dura até você sair.

> Uso pessoal e teste. Antes de distribuir para outras pessoas ainda faltam a revisão jurídica (LGPD) e a revisão de linguagem por profissional de saúde mental. Ver [docs/compliance](docs/compliance/README.md).

## Estrutura

```
docs/                  documentação (fonte de verdade do produto)
  features.md          requisitos, decisões, critérios de aceite e status de cada etapa
  screens.md           telas e fluxos
  contracts.md         tipos, banco local, cálculos e formatos de arquivo
  backend-contracts.md conta opcional (login, o que é salvo, merge, configuração)
  compliance/          LGPD, linguagem, acessibilidade e protocolo de teste com pessoas
  prompt-mestre.txt    pedido original do projeto
prototype/             protótipo navegável em HTML (abrir index.html)
web/                   o app (Next.js 15, TypeScript, Dexie, Vitest)
  src/app/             telas (App Router) e a rota /sw.js
  src/components/      AppShell, folha de episódio e componentes visuais
  src/lib/             banco local, cálculos, textos, plataforma e sync
  src/sw/sw.js         service worker (offline), servido com a versão do build
  supabase/schema.sql  tabela da conta (rodar no SQL Editor do Supabase)
```

Os caminhos citados dentro dos documentos são relativos à raiz do repositório.

## Rodar localmente

Requer Node.js 18.18 ou mais novo.

```bash
cd web
npm install
npm run dev        # http://localhost:3000
```

| Comando | O que faz |
|---|---|
| `npm run dev` | servidor de desenvolvimento (sem service worker) |
| `npm test` | testes (Vitest) |
| `npm run test:cov` | testes com cobertura de cálculos e banco |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript |
| `npm run build` e `npm start` | build de produção, com service worker e modo offline |

## Publicação

Hospedado na Vercel (projeto `ritmo`, ligado a este repositório, diretório raiz `web`):

- **push na `main`** publica em produção automaticamente;
- **push em outra branch** gera um preview, protegido por login da Vercel.

Para publicar sem passar pelo Git, rode da **raiz do repositório** (não de `web/`):

```bash
vercel deploy          # preview
vercel deploy --prod   # produção
```

Cada build gera um `sw.js` com versão própria: quem já instalou recebe a versão nova ao abrir o app com internet, e os caches antigos são apagados.

**Mudanças no banco local** (`web/src/lib/db`) rodam no aparelho de cada pessoa. Sempre crie uma `version(n+1)` com `.upgrade()` e nunca edite uma versão já publicada (ver `docs/contracts.md`).

## Como trabalhar

O processo segue as etapas de `docs/features.md`: requisito muda primeiro em `docs/features.md`, contrato em `docs/contracts.md` junto com `web/src/types`, e só depois o código. Antes de cada commit: `npm test`, `npm run lint` e `npm run typecheck` em `web/`.

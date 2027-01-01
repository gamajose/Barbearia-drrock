# Barbearia Dr. Rock (`Barber OS`) — Regras e Ponteiros para Agentes

Monorepo npm workspaces (`server/`, `web/`, `desktop/`) para gestão multi-loja de barbearias com SQLite local (`node:sqlite` WAL), WhatsApp automático, Túnel Cloudflare, feed `.ics`, PWA e instalador Windows 1-clique (Electron).

## Ponteiros de Navegação

- API & Serviços (`server/`): `server/src/routes/`, `server/src/services/` (`whatsapp.ts`, `tunnel.ts`, `ical.ts`, `scheduler.ts`, `eventBus.ts`), `server/src/db/` (`schema.ts`, `connection.ts`, `seed.ts`)
- Frontend React 19 + PWA (`web/`): `web/src/`
- Desktop Electron + Instalador (`desktop/`): `desktop/src/`, `desktop/electron-builder.yml`
- Vocabulário de domínio: `GLOSSARY.md`
- Testes: `server/src/app.test.ts`

## Comandos de Verificação

- Testes da API: `npm test`
- Build completo (`web` + `server` + `desktop`): `npm run build`
- Desenvolvimento integrado: `npm run dev`

## Invariantes & Fluxo Obrigatório

1. **Git / PR / SemVer:** criar branch dedicada a partir da `main` (`feat/...`, `fix/...`, `chore/...`), atualizar `VERSION`, `package.json` e `CHANGELOG.md`, abrir PR, fazer merge na `main` após testes passarem e publicar tag `vX.Y.Z`.
2. **Isolamento Local & Segredos:** nunca commitar bancos SQLite de clientes, sessões/credenciais do WhatsApp, tokens de Túnel Cloudflare, `.env*` ou artefatos de `desktop/release/`.
3. **Multi-loja & Migrações:** manter consultas e agendas estritamente escopadas por **Shop** e **Barber**; toda evolução de schema SQLite em `server/src/db/schema.ts` deve ser aditiva e compatível com instalações existentes.

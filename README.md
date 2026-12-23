# ✂️ Barbearia Dr. Rock — Barber OS v2.0

Sistema completo de gestão e agendamento para barbearias modernas, reformulado do zero para rodar **no PC (Instalador 1-Clique Windows `.exe`)**, **na Web** e **no Celular (PWA instalável no Android e iPhone)** — **sem depender de servidor central do desenvolvedor**.

Cada cliente (Cliente A, Cliente B, etc.) instala no computador da própria barbearia com banco **SQLite 100% isolado** e ativa o **Túnel Seguro Cloudflare** em 1 clique para acessar os mesmos dados de casa, no celular ou pela internet.

---

## Principais Recursos

- **Instalador Windows 1-Clique (`.exe`)**: baixa, instala, cria atalho na área de trabalho e mantém o servidor rodando na bandeja do sistema (System Tray) com opção de iniciar junto com o Windows.
- **Acesso PC, Web & Mobile com os mesmos dados em tempo real (SSE)**: acesse na rede Wi-Fi da loja ou de qualquer lugar pelo Túnel Cloudflare integrado (Modo Rápido gratuito ou Domínio Fixo) escaneando o QR Code no celular e instalando como App (PWA).
- **Multi-loja (Filiais) sem misturar agendas**:
  - **Dono / Admin** acompanha e gerencia todas as lojas juntas ou filtradas por unidade.
  - **Barbeiro** visualiza apenas a própria agenda, com etiqueta clara da unidade onde será o atendimento (`[Unidade Shopping]`).
- **WhatsApp Automático por QR Code + Botões de Cancelar (com motivo) / Remarcar**:
  - Conecte o WhatsApp da barbearia escaneando o QR Code direto em **WhatsApp & Túnel** (ou conecte sua Evolution API).
  - Ao agendar, o cliente recebe uma mensagem bem estruturada com link único (`/a/:token`) sem login onde pode **Cancelar informando o motivo** ou **Remarcar** vendo horários livres.
  - O **barbeiro é notificado na hora** (no painel + no WhatsApp dele) com o motivo do cancelamento ou o novo horário!
  - Lembrete automático enviado antes do atendimento.
- **Sincronização com Calendário do Celular (Google Agenda, iPhone e Outlook)**:
  - Feed `.ics` / `webcal://` individual para cada barbeiro, para cada loja e consolidado para o dono.
- **Portal Público de Agendamento Online** (`/agendar` e `/agendar/:slug`): compartilhe na bio do Instagram ou WhatsApp para clientes agendarem sozinhos.
- **Financeiro & Comissões**: faturamento por unidade, lucro líquido, cálculo automático de comissões por barbeiro com liquidação em 1 clique, lançamentos de caixa e exportação CSV.
- **CRM de Clientes**: histórico completo de visitas, observações de corte e aba **"Sem retorno (+20 dias)"** com link pronto de WhatsApp.
- **Serviços, Combos & Produtos**: catálogo por loja, pacotes promocionais, controle de estoque e venda rápida integrada ao caixa.
- **Backup 1-Clique**: download imediato do banco SQLite completo.

---

## Como Executar em Desenvolvimento

Requisitos: **Node.js 22.13+** (utiliza `node:sqlite` nativo, sem compilação C++).

```bash
npm install
npm run dev
```

- Backend API + Servidor Local: `http://127.0.0.1:3847`
- Frontend Vite (dev): `http://localhost:5173`

## Como Gerar o Instalador 1-Clique Windows (`.exe`)

```bash
npm run dist:win
```

O instalador pronto será gerado em:
```text
desktop/release/Barbearia-DrRock-Instalador-2.0.0.exe
```

Basta entregar esse único `.exe` para cada cliente (Cliente A, Cliente B...). Ao clicar uma vez, o programa instala tudo sozinho, abre o assistente de configuração inicial e cria o banco SQLite exclusivo daquela barbearia em `%APPDATA%\Barbearia Dr. Rock\data\`.

## Testes Automatizados

```bash
npm test
```

## Estrutura do Monorepo

- `server/` — API Express + SQLite (`node:sqlite` WAL) + WhatsApp Bridge (Baileys / Evolution API) + Cloudflare Tunnel Manager + Feed iCalendar `.ics` + SSE + Testes Vitest.
- `web/` — Frontend moderno React 19 + TypeScript + Tailwind CSS v4 + PWA (`manifest.webmanifest` + Service Worker).
- `desktop/` — Shell Electron + System Tray + Auto-Start Windows + Empacotador NSIS 1-Clique (`electron-builder`).

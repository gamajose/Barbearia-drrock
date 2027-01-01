# Changelog — Barbearia Dr. Rock

Todas as mudanças notáveis deste projeto são documentadas neste arquivo seguindo [Versionamento Semântico](https://semver.org/).

## [2.0.1] - 2027-01-01

### Adicionado
- `AGENTS.md` com ponteiros de navegação do monorepo (`server/`, `web/`, `desktop/`), comandos de verificação e invariantes multi-loja/Git.
- `GLOSSARY.md` com a linguagem ubíqua do **Barber OS** (`Shop`, `Barber`, `Customer`, `Appointment`, `Catalog Item`, `Calendar Feed`, `Public Tunnel`).

## [2.0.0] - 2026-12-23

### Reformulação Completa (Barber OS v2.0)
- **Arquitetura 100% Local + Acesso Remoto Seguro (Zero Servidor Central):**
  - Cada barbearia (Cliente A, Cliente B) executa seu próprio banco SQLite isolado (`node:sqlite` em modo WAL) no PC da loja.
  - **Gerenciador integrado de Túnel Cloudflare (`cloudflared`)** com modo 1-clique gratuito (`*.trycloudflare.com`) e modo Domínio Fixo (Token), permitindo acesso pelo celular/web de casa com os mesmos dados em tempo real (SSE) e QR Code para pareamento mobile.
- **Instalador Windows 1-Clique (`.exe`) + Web/PWA Mobile:**
  - Shell Electron com servidor embutido, bandeja do sistema (System Tray — mantém servidor, WhatsApp e túnel rodando ao fechar a janela) e opção de iniciar automaticamente com o Windows.
  - Frontend React 19 + Tailwind CSS v4 + PWA instalável no Android e iPhone sem custo de lojas.
- **Multi-loja & Controle de Acesso (RBAC):**
  - Gestão ilimitada de unidades/filiais com cor, endereço, horários e link próprio (`/agendar/:slug`) sem misturar agendas.
  - Perfis **Admin/Dono** (visão consolidada de todas as lojas), **Gerente** e **Barbeiro** (enxerga apenas seus atendimentos com identificação clara da loja).
- **WhatsApp Automático por QR Code + Autoatendimento do Cliente:**
  - Engine integrada via Baileys (pareamento por QR Code direto no painel) + suporte a Evolution API + fallback `wa.me`.
  - Confirmação estruturada com loja, barbeiro, serviço, valor e **link de autoatendimento (`/a/:token`)** sem login para o cliente **Cancelar informando o motivo** ou **Remarcar** vendo horários livres.
  - Notificação imediata ao barbeiro (alerta em tempo real no app + mensagem automática no WhatsApp) em novos agendamentos, cancelamentos (com motivo) e remarcações.
  - Agendador automático de lembretes antes do horário marcado.
- **Sincronização com Calendário do Celular (`.ics` / Google / iPhone):**
  - Feeds iCalendar (RFC-5545) individuais por barbeiro, por unidade e consolidado para o dono, além de download `.ics` e botão Google Agenda para clientes.
- **Módulos de Gestão de Mercado:**
  - **Portal Público de Agendamento Online** (`/agendar` e `/agendar/:slug`).
  - **Financeiro & Comissões** por barbeiro e por unidade, repasses em 1 clique, lançamentos manuais e exportação CSV.
  - **CRM de Clientes** com histórico, anotações e aba de retenção (+20 dias sem retorno) com disparo 1-clique no WhatsApp.
  - **Serviços, Combos e Produtos** com controle de estoque e venda rápida integrada ao caixa/comissões.
  - **Wizard de Primeiro Acesso** e **Backup 1-Clique** do arquivo `.sqlite`.

## [0.0.1] - 2020-09-01
- Versão inicial legada em React Native 0.63 (template DevBarber).

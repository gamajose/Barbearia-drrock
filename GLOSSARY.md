# Barbearia Dr. Rock — Glossário de Domínio

Linguagem ubíqua do **Barber OS** (multi-loja, SQLite local, WhatsApp, `.ics` e PWA).

## Termos

**Shop**:
Uma unidade física/filial da barbearia com catálogo, caixa e agenda próprios, identificada por `slug` no portal público (`/agendar/:slug`).
_Avoid_: Loja genérica, Empresa, Filial sem escopo

**Barber**:
Profissional vinculado a uma ou mais **Shops** que visualiza apenas sua própria agenda e acumula comissões sobre atendimentos concluídos.
_Avoid_: Funcionário, Usuário genérico

**Customer**:
Cliente atendido na barbearia, com histórico de visitas, observações de corte e monitoramento de retorno (`Sem retorno +20 dias`).
_Avoid_: Lead, Contato

**Appointment**:
Agendamento de um **Customer** com um **Barber** em uma **Shop**, associado a um link público único (`/a/:token`) que permite cancelar com motivo ou remarcar sem login.
_Avoid_: Reserva, Horário solto

**Catalog Item**:
Serviço avulso, Combo promocional ou Produto de venda rápida cadastrado por **Shop** com preço, duração ou estoque.
_Avoid_: SKU genérico

**Calendar Feed**:
Assinatura iCalendar (`.ics` / `webcal://`) gerada por **Barber**, por **Shop** ou consolidada para o dono sincronizar no Google Agenda/iOS/Outlook.
_Avoid_: Export de agenda

**Public Tunnel**:
Conexão Cloudflare Tunnel (Modo Rápido ou Domínio Fixo) gerenciada por `server/src/services/tunnel.ts` para expor a instância local com segurança na internet.
_Avoid_: Proxy, VPN

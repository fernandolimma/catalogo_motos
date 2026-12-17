# Catalogo_Motos

Plataforma web para catálogo de motocicletas, captação de contatos e organização inicial do atendimento comercial da Independência Motos. O projeto é um monorepo npm com React/Vite, Fastify, Prisma e PostgreSQL.

> **Estado do projeto:** o catálogo público, o cadastro persistente de leads, login administrativo, consulta/atualização inicial de leads, CRUD básico de estoque e vendedores, documentação OpenAPI e execução por Docker foram implementados. A lista de limitações abaixo distingue claramente o que ainda não está pronto para produção.

## Arquitetura

- `apps/web`: React, TypeScript, Vite, Tailwind, TanStack Router/Query, Axios, React Hook Form, Zod, Recharts e ícones Lucide. Os componentes locais seguem o padrão de componentes shadcn/ui.
- `apps/api`: Fastify, TypeScript, Prisma, PostgreSQL, Zod, JWT em cookie HttpOnly, bcrypt e logs Pino (logger do Fastify).
- `apps/api/prisma`: modelo relacional e migrações versionadas.
- `docker-compose.yml`: PostgreSQL persistente, API e frontend estático servido pelo Nginx.

O navegador só conversa com a API; a API aplica as regras de acesso e é a única camada que consulta o PostgreSQL. Valores monetários são persistidos como centavos inteiros (`BigInt`) e serializados como strings decimais.

O acesso automatizado à referência pública visual apresentou somente a tela de aviso de cookies. Por isso, o catálogo usa uma identidade própria e configurável, sem inventar preços, ofertas, imagens ou condições comerciais da loja.

## Pré-requisitos

- Node.js 22 ou superior (o Dockerfile usa Node 22).
- npm 9 ou superior.
- Docker Desktop com Docker Compose v2, ou PostgreSQL 16 para execução local.

## Início rápido com Docker

1. Copie e edite o arquivo de ambiente. Defina senhas únicas; `ADMIN_PASSWORD` deve ter ao menos 12 caracteres e `JWT_SECRET` ao menos 32.

   ```powershell
   Copy-Item .env.example .env
   ```

2. Inicie os serviços:

   ```powershell
   docker compose up --build
   ```

   Os builds usam `npm ci` e o `package-lock.json` versionado para instalar as mesmas versões de dependências. Após alterar as dependências, atualize o lockfile com `npm install` antes de gerar as imagens.

   O PostgreSQL aguarda health check. A API aplica migrações e cria/atualiza o administrador inicial a partir das variáveis de ambiente antes de iniciar. Os dados ficam no volume `postgres_data`.

   As portas do banco, API e frontend são publicadas apenas em `127.0.0.1`; um proxy reverso no host pode encaminhar tráfego para `8080` e `3001` sem expor o PostgreSQL à rede.

3. Acesse:

   - Catálogo: <http://localhost:8080>
   - Login/CRM: <http://localhost:8080/login>
   - Gestão de contas (administrador): <http://localhost:8080/admin/usuarios>
   - API e Swagger: <http://localhost:3001/docs>
   - Health check: <http://localhost:3001/health>

   Use `ADMIN_EMAIL` e `ADMIN_PASSWORD` definidos no `.env`.

Para desligar sem apagar os dados: `docker compose down`. **Não** use `docker compose down -v` salvo se quiser remover intencionalmente o banco persistido.

## Desenvolvimento local

1. Copie `.env.example` para `.env`, ajuste `DATABASE_URL` para seu PostgreSQL local e configure `JWT_SECRET`, `ADMIN_EMAIL` e `ADMIN_PASSWORD`.
2. Instale e gere o cliente Prisma:

   ```

   Para desenvolver a API fora do Docker com WhatsApp ativo, deixe os serviços Evolution rodando por Compose e use `EVOLUTION_API_URL=http://localhost:8081` no `.env`.powershell
   npm install
   npm run db:generate
   npm run db:migrate -w @catalogo/api
   npm run db:seed
   ```

   `db:migrate` aplica migrações existentes; para criar uma nova durante o desenvolvimento, use `npm run db:migrate:dev -w @catalogo/api -- --name nome_da_mudanca`.
3. Rode API e frontend em dois processos:

   ```powershell
   npm run dev
   ```

   Frontend: <http://localhost:5173>. API: <http://localhost:3001>.

## Variáveis de ambiente

| Variável | Uso |
|---|---|
| `NODE_ENV` | Ambiente; use `production` no deploy. |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | Banco no Docker Compose. Troque as senhas demonstrativas antes de iniciar. |
| `DATABASE_URL` | Conexão Prisma; Compose define o endereço interno do banco para a API. |
| `API_PORT`, `API_HOST` | Porta e endereço de bind da API. |
| `WEB_ORIGIN` | Origens exatas autorizadas no CORS, separadas por vírgula. Também é verificada nas operações autenticadas que alteram dados. |
| `VITE_API_URL` | URL pública da API embutida no build do frontend. Em produção, use a URL HTTPS pública. |
| `VITE_GTM_ID` | ID público do Google Tag Manager (`GTM-XXXXXXX`), embutido no build do frontend. Vazio mantém a integração desativada. |
| `JWT_SECRET` | Segredo da sessão; mínimo de 32 caracteres em produção. Gere um valor aleatório e exclusivo. |
| `COOKIE_SECURE` | Defina `true` em HTTPS. Em desenvolvimento local, `false`. |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Credenciais do administrador criado pelo seed. A senha precisa de pelo menos 12 caracteres. O seed atualiza o usuário para refletir essas variáveis. |
| `SEED_DEMO_DATA` | `true` cria uma única motocicleta DEMO não publicada e indisponível; padrão `false`. |
| `WHATSAPP_PROVIDER`, `EVOLUTION_API_URL`, `EVOLUTION_API_KEY`, `EVOLUTION_INSTANCE`, `EVOLUTION_WEBHOOK_SECRET`, `EVOLUTION_POSTGRES_PASSWORD` | API, configuração legada, autenticação do webhook e banco isolado da Evolution API. As novas instâncias do chat são individuais e não usam `EVOLUTION_INSTANCE`. Use segredos aleatórios diferentes; no Docker, a URL interna padrão é `http://evolution:8080`. |
| `EMAIL_PROVIDER`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | Configuração do envio de e-mails via SMTP. O adaptador está preparado, mas o disparo real é bloqueado até decisão de produção. |
| `STORAGE_PROVIDER`, `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Preparação para armazenamento de mídia/imagens. Ainda não está habilitado em produção. |

O arquivo `.env.example` contém apenas valores demonstrativos. Não o use como configuração de produção.

### Google Tag Manager

Para ativar o GTM no catálogo público, defina `VITE_GTM_ID` no `.env` e reconstrua a imagem web. O contêiner só é carregado após o visitante aceitar os cookies de medição; a escolha pode ser alterada no rodapé. Ao recusar após aceitar, a página é recarregada para interromper os scripts; cookies já criados por terceiros não são removidos automaticamente. O login e o CRM não carregam o contêiner.

O GTM é uma aplicação de página única: configure no próprio contêiner as tags, os eventos e a medição de navegação desejados, evitando enviar dados pessoais, parâmetros sensíveis ou conteúdo de formulários. Antes de ativar tags, revise o aviso de privacidade e suas configurações de consentimento e compartilhamento de dados.

### Aplicativo instalável (PWA)

O catálogo e o CRM podem ser instalados pelo menu do navegador, em HTTPS ou em `localhost`. No iPhone/iPad, use Compartilhar e depois “Adicionar à Tela de Início”. O catálogo, o CRM e o WhatsApp exigem conexão; se uma navegação ocorrer sem internet, o aplicativo apresenta uma página de aviso. O service worker armazena somente essa página, não os dados de clientes nem as respostas da API.

## Funcionalidades disponíveis

### Catálogo e captação

- Catálogo público paginado com busca textual, marca e faixa de preço suportadas pela API.
- Na página inicial e nos catálogos dos vendedores, os filtros por grupo usam os grupos cadastrados em Configurações; “Street” é selecionado inicialmente e “Todos” também inclui motos sem grupo.
- Detalhe por slug, galeria cadastrada, ficha técnica, preço e dados do vendedor principal.
- Catálogo público individual por vendedor e identificação de vendedor/moto no formulário.
- Formulário valida nome, telefone, e-mail obrigatório, mensagem, horário e consentimento; registra página/UTM, consentimento e atividade.
- Telefones são normalizados e únicos. Contatos repetidos atualizam campos não vazios e registram nova atividade/interesse sem duplicar o lead.
- Leads não são criados para motos não publicadas ou indisponíveis. Rate limits públicos protegem login e captação.

### CRM e estoque

- Login com cookie JWT `HttpOnly`, `SameSite=Strict`, senha bcrypt e bloqueio temporário após tentativas inválidas.
- Administração exclusiva para ADMIN em `/admin/usuarios`: criar contas, definir perfis, vincular vendedores, redefinir senhas e bloquear/reativar acessos; mudanças de senha, perfil ou status revogam tokens anteriores.
- Tela `/admin/configuracoes` exclusiva para ADMIN cadastrar opções de grupo, modelo, categoria, ano (inclusive formatos como `26/27`), versão e origem de leads.
- Cadastro manual de leads para ADMIN e SELLER em `/admin/leads/cadastrar`, vinculado ao vendedor responsável e a uma origem configurada; é possível selecionar uma motocicleta disponível no catálogo para exibi-la no funil.
- Painel administrativo com barra lateral responsiva para navegar entre dashboard, funil Kanban, estoque e contas; opções de gestão aparecem conforme o perfil autenticado.
- Perfis iniciais e restrição de vendedor aos próprios leads no backend.
- Lista paginada de leads, busca, filtro de etapa, ficha e histórico; anotações e atualização auditada do funil.
- Tela Kanban dedicada para acompanhar leads em todas as etapas, pesquisar contatos e mover cartões por arrastar/soltar ou seletor de etapa.
- Leads transferidos diretamente de “Lead perdido” para “Novo lead” recebem a tag permanente “Remarketing”, inclusive quando essa movimentação já consta no histórico; a identificação aparece no funil e na ficha do lead.
- Indicadores reais por etapa e taxa de conversão (vendas concluídas / todos os leads).
- Relatórios filtráveis por data com recebimento diário, distribuição por etapa/origem/vendedor, conversão dos leads do período, vendas e receita por data de fechamento; exportação agregada em CSV.
- O gráfico de leads e vendas por origem compara os leads recebidos no período selecionado com aqueles que estão atualmente em “Venda concluída”, independentemente da data de fechamento.
- O card “Etapas no período” apresenta as etapas atuais dos leads recebidos no mês corrente, independentemente do filtro de datas dos demais relatórios e do CSV.
- Telas administrativas separadas para cadastrar motocicletas, gerenciar a lista de motocicletas cadastradas (incluindo publicação e estado do estoque) e cadastrar/editar vendedores. O formulário usa grupos, modelos, categorias, anos e versões cadastrados em Configurações, além de várias cores e disponibilidade para todos os vendedores.
- API autenticada para cadastrar/editar motos e vendedores.
- Swagger/OpenAPI em `/docs`.

## Endpoints implementados

Prefixo: `/api/v1`.

| Método | Endpoint | Acesso |
|---|---|---|
| `POST` | `/auth/login` | Público, limitado por taxa |
| `POST` | `/auth/logout` | Público |
| `GET` | `/auth/me` | Sessão |
| `GET` | `/public/motorcycles` | Público |
| `GET` | `/public/motorcycles/:slug` | Público |
| `GET` | `/public/sellers` | Público |
| `GET` | `/public/sellers/:slug` | Público |
| `POST` | `/public/leads` | Público, limitado por taxa |
| `GET` | `/leads`, `/leads/:id` | Sessão; escopo de vendedor aplicado |
| `POST` | `/leads/:id/activities` | Sessão |
| `PATCH` | `/crm/leads/:id/stage` | Sessão; alteração auditada |
| `GET` | `/crm/overview` | Sessão; escopo de vendedor aplicado |
| `GET` | `/crm/reports?from=YYYY-MM-DD&to=YYYY-MM-DD` | Sessão; relatório limitado ao escopo do usuário e a períodos de até 365 dias |
| `GET` | `/whatsapp/status`, `/whatsapp/chats?q=termo&filter=all\|unread\|starred\|archived` | Administrador, supervisor, gerente ou vendedor; conversas no escopo do lead |
| `GET` | `/whatsapp/leads/:leadId/chat` | Sessão autorizada; localizar conversa pelo Lead e telefone |
| `GET/POST` | `/whatsapp/chats/:id/messages` | Sessão autorizada; histórico e envio de texto |
| `POST` | `/whatsapp/chats/:id/media` | Sessão autorizada; envio de imagem, vídeo, áudio e documentos até 8 MB |
| `GET` | `/whatsapp/chats/:id/messages/:messageId/media` | Sessão autorizada; carregar mídia recebida sob demanda |
| `POST` | `/whatsapp/chats/:id/messages/:messageId/reaction`, `/whatsapp/chats/:id/messages/:messageId/forward` | Sessão autorizada; reagir e reencaminhar |
| `PATCH/DELETE` | `/whatsapp/chats/:id/messages/:messageId` | Sessão autorizada; editar texto enviado e apagar mensagem para todos |
| `PATCH` | `/whatsapp/chats/:id/read`, `/whatsapp/chats/:id/preferences` | Sessão autorizada; marcar como lida e organizar conversa |
| `POST` | `/whatsapp/connect` | Exclusivo para administrador |
| `POST` | `/whatsapp/webhook` | Evolution API; segredo compartilhado no cabeçalho `x-evolution-webhook-secret` |
| `GET/POST/PATCH` | `/motorcycles`, `/motorcycles/:id` | Administrador/supervisor/gerente |
| `GET/POST/PATCH` | `/sellers`, `/sellers/:id` | Administrador/supervisor/gerente |
| `GET/POST/PATCH` | `/users`, `/users/:id` | Exclusivo para administrador |

Entradas são validadas no backend. A API retorna erro genérico sem detalhes internos e não inclui hashes de senha em respostas.

## Primeiro administrador

O seed usa `ADMIN_EMAIL`, `ADMIN_NAME` e `ADMIN_PASSWORD` e faz upsert idempotente. Configure a senha por variável de ambiente antes da primeira inicialização. Para trocar a credencial, altere a variável e execute novamente `npm run db:seed` ou recrie o serviço da API. **Nunca** inclua a senha no repositório, seed ou logs.

## Evolution API e WhatsApp

O Docker Compose executa a Evolution API `v2.3.7` com banco PostgreSQL, Redis e volume persistente para a sessão do WhatsApp. O serviço API da loja acessa a Evolution pela rede interna do Docker; a porta `8081` fica vinculada apenas a `127.0.0.1` para diagnóstico local. A chave da Evolution e o segredo do webhook nunca são enviados ao navegador.

Nas próprias conversas, o botão de microfone permite gravar, ouvir, descartar ou enviar mensagens de voz de até 2 minutos e 8 MB. A gravação exige permissão para usar o microfone e um navegador compatível em HTTPS ou localhost. A Evolution converte o áudio para o formato de mensagem de voz do WhatsApp; respostas citadas não são suportadas para gravações.

No campo de mensagem, Enter envia o texto e Shift+Enter insere uma nova linha.

1. Gere valores aleatórios diferentes para `EVOLUTION_API_KEY`, `EVOLUTION_WEBHOOK_SECRET` e `EVOLUTION_POSTGRES_PASSWORD` no `.env`.
2. Suba os serviços com `docker compose up --build -d`.
3. Cada usuário entra no CRM, abre **WhatsApp** e seleciona **Conectar** para vincular seu próprio número.
4. No telefone, acesse **Aparelhos conectados** e leia o QR Code. A sessão e as conversas ficam persistidas nos volumes Docker.

A Evolution salva mensagens e entrega eventos ao webhook autenticado do CRM. Cada usuário acessa e responde às conversas do seu próprio número, inclusive quando não estão associadas a um lead. Administradores, supervisores e gerentes também visualizam as conversas dos demais usuários, somente para leitura. As conversas da antiga instância compartilhada permanecem em um histórico sem proprietário, visível somente aos administradores e sem envio de mensagens. Para atender um lead pelo próprio número, abra uma nova conversa a partir do funil; o histórico antigo não é transferido nem mesclado.

A caixa de entrada permite pesquisar contatos e conteúdo das mensagens, filtrar conversas não lidas, favoritas ou arquivadas, além de fixar, favoritar, silenciar e arquivar conversas próprias. Ao abrir uma conversa própria, as mensagens recebidas são marcadas como lidas; a consulta de conversas de outros usuários não altera seu estado. As preferências ficam salvas no banco do CRM. O chat suporta texto, envio de imagens, vídeos, áudios e documentos de até 8 MB, visualização sob demanda de mídia recebida, respostas citadas, reações, edição de texto enviado, remoção para todos e reencaminhamento entre conversas do próprio número. O reencaminhamento é feito como novo envio, pois a Evolution não fornece uma operação nativa de encaminhamento. Gerenciamento de contatos e grupos permanece para a etapa seguinte.

As atividades automáticas de mensagens exibidas na ficha do lead respeitam as mesmas permissões do chat. A sessão compartilhada antiga não é desconectada automaticamente; enquanto permanecer ativa, seus eventos continuarão no histórico antigo.

Os testes de integração de WhatsApp, usuários e leads usam exclusivamente um banco PostgreSQL de testes chamado `catalogo_whatsapp_test`, com as migrações aplicadas. Defina `WHATSAPP_TEST_DATABASE_URL` com a URL desse banco antes de executar os testes da API; sem essa variável, esses testes são ignorados. Não use um banco com dados reais.

## Backup e restauração

Backup do PostgreSQL no Docker:

```powershell
docker compose exec -T db pg_dump -U catalogo -d catalogo_motos > .\catalogo_motos.sql
```

Restauração em um banco vazio (primeiro copie o arquivo para o container):

```powershell
docker compose cp .\catalogo_motos.sql db:/tmp/catalogo_motos.sql
docker compose exec db psql -U catalogo -d catalogo_motos -f /tmp/catalogo_motos.sql
```

Adapte usuário e banco às variáveis `POSTGRES_USER` e `POSTGRES_DB`. Armazene backups criptografados fora do host e teste periodicamente a restauração. O volume Docker, sozinho, não é backup.

## Deploy em VPS

1. Instale Docker Engine/Compose em uma VPS Linux e configure DNS para o domínio.
2. Faça checkout do projeto, crie `.env` com segredos aleatórios e defina `NODE_ENV=production`, `COOKIE_SECURE=true`, `WEB_ORIGIN=https://seudominio`, e `VITE_API_URL=https://api.seudominio/api/v1` (ou uma URL na mesma origem).
3. Restrinja no firewall o acesso externo às portas do banco (`5432`). Em produção, publique somente o Nginx/proxy reverso; a API e o banco devem ficar em rede privada.
4. Configure proxy reverso HTTPS (por exemplo, Caddy ou Nginx com certificado ACME) para o frontend e a API. O proxy da API precisa encaminhar `Host`, `X-Forwarded-For` e `X-Forwarded-Proto`.
5. Execute `docker compose up -d --build`, verifique `/health`, Swagger, login, catálogo e envio de lead, e configure backups externos.
6. Planeje rotação de `JWT_SECRET` (invalida as sessões), atualização de imagens e política de retenção/LGPD.

O Compose fornecido é uma base reproduzível, não substitui hardening de VPS, firewall, TLS, gestão de segredos, observabilidade ou revisão jurídica.

### Dokploy

Para publicar `indmotoscrm.com.br` e `www.indmotoscrm.com.br` usando a rede e o resolvedor HTTPS do Dokploy, defina `WEB_ORIGIN=https://indmotoscrm.com.br,https://www.indmotoscrm.com.br` e `VITE_API_URL=/api/v1` no `.env`, então inicie a stack com:

```sh
docker volume create indmotoscrm_seller_uploads
docker volume create indmotoscrm_evolution_instances
docker volume create indmotoscrm_evolution_redis_data_migrated
docker compose -f docker-compose.yml -f docker-compose.dokploy.yml up --build -d
```

Crie esses volumes persistentes antes da primeira inicialização. O overlay encaminha `/api` e `/docs` à API, o restante ao frontend e redireciona HTTP para HTTPS pela rede externa `dokploy-network`. Configure os registros DNS A e CNAME antes de iniciar para que o Traefik possa emitir os certificados ACME. Os bancos, a API e a Evolution continuam sem portas públicas.

## Qualidade e validação

```powershell
npm run typecheck
npm test --workspaces --if-present
npm run build
```

Teste a persistência de ponta a ponta com PostgreSQL disponível (Docker Compose), crie uma moto pelo endpoint administrativo, publique-a e envie um lead pelo catálogo. O diretório `apps/api/prisma/migrations` contém o histórico aplicado ao banco.

## Limitações conhecidas — não declarar como concluídas

- O escopo completo do prompt ainda não foi concluído. Não há recuperação/renovação de sessão, configuração fina de permissões por ação, workflow de tarefas/agendamentos, distribuição equilibrada, Kanban drag-and-drop ou regras de transição.
- Não há notificações por e-mail, automações, anexos, upload de imagens/S3 ou armazenamento externo de segredos.
- Relatórios além do resumo atual, filtros avançados, CSV, exportação/exclusão formal LGPD, configurações globais e ferramentas para retenção não estão implementados.
- Faltam edição completa de vendedores no painel, SEO dinâmico/Open Graph/sitemap/robots, testes de integração com PostgreSQL, testes E2E e teste de responsividade automatizado.
- O aviso de privacidade é uma base textual; a loja deve revisar finalidade, contato do encarregado, retenção e direitos antes de produção.
- O acesso automatizado à referência CRM não foi realizado e nenhuma credencial de terceiros foi fornecida.

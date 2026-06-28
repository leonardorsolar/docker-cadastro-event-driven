# 👤 Cadastro de Usuário — Request/Response + Event-Driven

Exemplo didático que mostra os dois padrões de comunicação integrados em uma única ação: cadastrar um usuário.

---

## ▶️ Como rodar

### 1. Subir os containers

```bash
docker compose up --build
```

Aguarde todas as confirmações no terminal:

```
api-1          | ✅ PostgreSQL conectado
api-1          | ✅ Tabela usuarios pronta
api-1          | ✅ RabbitMQ conectado
api-1          | 🚀 API rodando em http://localhost:3001
email-worker-1 | 📧 Email Worker pronto — aguardando eventos...
log-worker-1   | 📋 Log Worker pronto — aguardando eventos...
```

### 2. Abrir o frontend

Abra o arquivo `frontend/index.html` diretamente no navegador.

### 3. Cadastrar um usuário

Preencha nome e e-mail e clique em **Cadastrar**. Observe o terminal — você verá os dois padrões acontecendo ao mesmo tempo:

```
api-1          | ✅ [REQUEST/RESPONSE] Usuário salvo: leo@iff.edu.br
api-1          | 📢 [EVENT-DRIVEN] Evento publicado: usuario_criado → leo@iff.edu.br

email-worker-1 | 📧 [EMAIL] Enviando e-mail de boas-vindas para leo@iff.edu.br...
log-worker-1   | 📋 [LOG] Auditoria registrada: leo@iff.edu.br (id=1)

email-worker-1 | ✅ [EMAIL] E-mail enviado para Leonardo <leo@iff.edu.br>
```

> O frontend recebe a resposta **antes** do e-mail terminar. Esse é o ponto central do Event-Driven.

### 4. Parar tudo

```bash
docker compose down
```

---

## 🧪 Experimentos para entender melhor

### Experimento 1 — Derrubar um worker e ver a fila guardar o evento

```bash
# Para o email-worker
docker compose stop email-worker

# Cadastre 2 ou 3 usuários normalmente pelo frontend
# O log continua funcionando. O e-mail fica na fila esperando.

# Sobe o worker de volta
docker compose start email-worker

# Os e-mails pendentes são processados automaticamente
```

**O que isso ensina:** se um serviço cair, o RabbitMQ guarda os eventos. Nenhum dado é perdido. A API nunca ficou bloqueada esperando.

---

### Experimento 2 — Ver os dois consumers no painel do RabbitMQ

Acesse **http://localhost:15672** com login `admin` / `admin`.

Vá em **Queues and Streams** → clique em `usuario_criado`.

Você verá:
- **Consumers: 2** — email-worker e log-worker ambos conectados à mesma fila
- O gráfico de mensagens publicadas e consumidas em tempo real

---

### Experimento 3 — Testar a API direto (sem frontend)

```bash
# Cadastrar usuário
curl -X POST http://localhost:3001/usuarios \
  -H "Content-Type: application/json" \
  -d '{"nome": "Leonardo", "email": "leo@iff.edu.br"}'

# Listar usuários
curl http://localhost:3001/usuarios
```

---

## 📁 Estrutura do projeto

```
cadastro/
├── docker-compose.yml     ← orquestra os 5 serviços
├── api/                   ← Request/Response + publica evento
│   ├── index.js
│   ├── package.json
│   └── Dockerfile
├── email-worker/          ← consome evento → simula e-mail
│   ├── worker.js
│   ├── package.json
│   └── Dockerfile
├── log-worker/            ← consome evento → grava auditoria
│   ├── worker.js
│   ├── package.json
│   └── Dockerfile
└── frontend/
    └── index.html         ← formulário HTML puro (sem framework)
```

---

## 🐳 Serviços no docker-compose.yml

| Serviço | Imagem | Porta | Função |
|---|---|---|---|
| `postgres` | postgres:16-alpine | 5432 | Armazena os usuários |
| `rabbitmq` | rabbitmq:3-management | 5672 / 15672 | Fila de eventos |
| `api` | build local | 3001 | Cadastra e publica evento |
| `email-worker` | build local | — | Consome e simula e-mail |
| `log-worker` | build local | — | Consome e grava log |

---

## 🔄 Os dois padrões na mesma ação

### Request/Response (síncrono)

```
[Frontend]  →  POST /usuarios  →  [API]
                                    |
                              salva no banco
                                    |
[Frontend]  ←  { ok: true }  ←  [API]
```

O cliente envia, espera, recebe. Fluxo direto e previsível. Usado quando a resposta é necessária para continuar.

---

### Event-Driven (assíncrono)

```
[API]  →  publica "usuario_criado"  →  [RabbitMQ]
                                            |
                              ┌─────────────┴─────────────┐
                         [email-worker]            [log-worker]
                        envia e-mail               grava log
```

A API não chama o e-mail. A API não chama o log. Ela apenas avisa que algo aconteceu — e cada worker reage de forma independente.

---

## 📌 Conceitos ensinados

| Conceito | Onde aparece |
|---|---|
| Request/Response | `POST /usuarios` — resposta imediata ao frontend |
| Event-Driven | `channel.sendToQueue('usuario_criado', ...)` na API |
| Desacoplamento | API não importa nem chama email-worker ou log-worker |
| Resiliência | Worker caído não bloqueia a API — evento fica na fila |
| Fan-out | Um evento → dois workers reagem ao mesmo tempo |
| Volume persistente | `dados_postgres:` — usuários sobrevivem ao `docker compose down` |
| Retry de conexão | Loop de tentativas nos três serviços Node |

---

## ⚖️ Quando usar cada padrão

| Situação | Padrão recomendado | Por quê |
|---|---|---|
| Salvar dado e confirmar ao usuário | Request/Response | O usuário precisa da resposta para continuar |
| Enviar e-mail após cadastro | Event-Driven | Pode acontecer depois, sem travar a resposta |
| Verificar se e-mail já existe | Request/Response | Precisa da resposta antes de prosseguir |
| Notificar outros sistemas | Event-Driven | Cada sistema reage no seu tempo |
| Buscar lista de produtos | Request/Response | Resultado imediato necessário |
| Gerar relatório pesado | Event-Driven | Processamento longo não deve travar o usuário |

---
estudo:

O widget tem 5 etapas navegáveis com o código destacado e explicações de cada linha importante. Aqui está o resumo do que cada etapa ensina:
Etapa 1 — Conexão com RabbitMQ: o loop de tentativas resolve o problema clássico de containers subindo em ordens diferentes. assertQueue com durable: true garante que a fila persiste mesmo se o RabbitMQ reiniciar.
Etapa 2 — Request/Response: o INSERT no PostgreSQL e o res.json() são síncronos entre si — o frontend espera só essa parte. O ponto chave: res.json() é chamado sem await de nenhum worker.
Etapa 3 — Publica o evento: sendToQueue() não bloqueia. Ele empurra a mensagem no buffer do canal e retorna imediatamente. persistent: true é o que faz a mensagem sobreviver se o broker reiniciar antes de alguém consumir.
Etapa 4 — email-worker consome: channel.consume() registra um callback que fica ouvindo para sempre. O ack é o coração do sistema — sem ele, a mensagem fica em Unacked e o RabbitMQ reenvia se o worker cair.
Etapa 5 — log-worker consome a mesma fila: os dois workers assinam a mesma fila, mas cada mensagem vai para apenas um deles — não é broadcast, é balanceamento. Para adicionar um terceiro worker, basta criar um novo serviço. A API não muda uma linha.

## 🚀 Próximos passos

- Adicionar um terceiro worker (ex: `analytics-worker`) sem mexer na API — demonstra o desacoplamento na prática
- Usar `exchange` do RabbitMQ no lugar de fila direta para fan-out real
- Persistir os logs do `log-worker` no PostgreSQL em vez de arquivo
- Adicionar rota `GET /usuarios/:id` para mostrar Request/Response com parâmetro

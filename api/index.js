const express = require('express')
const cors    = require('cors')
const { Pool } = require('pg')
const amqp    = require('amqplib')

const app = express()
app.use(cors())
app.use(express.json())

const db = new Pool({ connectionString: process.env.DATABASE_URL })
let channel

const FILA = 'usuario_criado'

// ── Conecta ao RabbitMQ ───────────────────────────────────────────────────────
async function conectarRabbit() {
  let tentativas = 0
  while (tentativas < 10) {
    try {
      const conn = await amqp.connect(process.env.RABBITMQ_URL)
      channel = await conn.createChannel()
      await channel.assertQueue(FILA, { durable: true })
      console.log('✅ RabbitMQ conectado')
      return
    } catch {
      tentativas++
      console.log(`⏳ Aguardando RabbitMQ... tentativa ${tentativas}`)
      await new Promise(r => setTimeout(r, 3000))
    }
  }
}

// ── Cria tabela de usuários ───────────────────────────────────────────────────
async function setup() {
  await db.query(`
    CREATE TABLE IF NOT EXISTS usuarios (
      id         SERIAL PRIMARY KEY,
      nome       TEXT NOT NULL,
      email      TEXT UNIQUE NOT NULL,
      criado_em  TIMESTAMP DEFAULT NOW()
    )
  `)
  console.log('✅ Tabela usuarios pronta')
}

// ── POST /usuarios ────────────────────────────────────────────────────────────
// REQUEST/RESPONSE: cadastra e responde imediatamente
// EVENT-DRIVEN: publica o evento para os workers reagirem depois
app.post('/usuarios', async (req, res) => {
  const { nome, email } = req.body

  if (!nome || !email) {
    return res.status(400).json({ erro: 'Nome e email são obrigatórios' })
  }

  // ── [REQUEST/RESPONSE] Salva no banco e responde ──────────────────────────
  let usuario
  try {
    const { rows } = await db.query(
      'INSERT INTO usuarios (nome, email) VALUES ($1, $2) RETURNING *',
      [nome, email]
    )
    usuario = rows[0]
    console.log(`✅ [REQUEST/RESPONSE] Usuário salvo: ${email}`)
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ erro: 'E-mail já cadastrado' })
    }
    return res.status(500).json({ erro: 'Erro ao salvar usuário' })
  }

  // ── [EVENT-DRIVEN] Publica evento — API não espera os workers ────────────
  const evento = {
    tipo: 'usuario_criado',
    payload: { id: usuario.id, nome: usuario.nome, email: usuario.email },
    timestamp: new Date().toISOString()
  }
  channel.sendToQueue(FILA, Buffer.from(JSON.stringify(evento)), { persistent: true })
  console.log(`📢 [EVENT-DRIVEN] Evento publicado: usuario_criado → ${email}`)

  // Responde imediatamente — sem esperar e-mail ou log
  res.status(201).json({ ok: true, usuario })
})

// ── GET /usuarios ─────────────────────────────────────────────────────────────
app.get('/usuarios', async (req, res) => {
  const { rows } = await db.query('SELECT * FROM usuarios ORDER BY criado_em DESC')
  res.json(rows)
})

// ── Inicializa ────────────────────────────────────────────────────────────────
async function iniciar() {
  let tentativas = 0
  while (tentativas < 10) {
    try {
      await db.query('SELECT 1')
      console.log('✅ PostgreSQL conectado')
      break
    } catch {
      tentativas++
      console.log(`⏳ Aguardando PostgreSQL... tentativa ${tentativas}`)
      await new Promise(r => setTimeout(r, 3000))
    }
  }

  await setup()
  await conectarRabbit()
  app.listen(3001, () => console.log('🚀 API rodando em http://localhost:3001'))
}

iniciar()

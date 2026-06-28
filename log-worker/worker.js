const amqp = require('amqplib')
const fs   = require('fs')
const path = require('path')

const FILA    = 'usuario_criado'
const LOG_FILE = path.join('/tmp', 'auditoria.log')

async function iniciar() {
  let tentativas = 0
  while (tentativas < 10) {
    try {
      const conn = await amqp.connect(process.env.RABBITMQ_URL)
      const channel = await conn.createChannel()
      await channel.assertQueue(FILA, { durable: true })
      channel.prefetch(1)

      console.log('📋 Log Worker pronto — aguardando eventos...')

      channel.consume(FILA, (msg) => {
        const evento = JSON.parse(msg.content.toString())
        const { id, nome, email } = evento.payload

        const linha = `[${evento.timestamp}] USUARIO_CRIADO | id=${id} | nome="${nome}" | email=${email}\n`

        // Grava em arquivo de log (em produção: Elasticsearch, CloudWatch etc.)
        fs.appendFileSync(LOG_FILE, linha)

        console.log(`📋 [LOG] Auditoria registrada: ${email} (id=${id})`)
        console.log(`   Arquivo: ${LOG_FILE}`)

        channel.ack(msg)
      })

      return
    } catch {
      tentativas++
      console.log(`⏳ Aguardando RabbitMQ... tentativa ${tentativas}`)
      await new Promise(r => setTimeout(r, 3000))
    }
  }
}

iniciar()

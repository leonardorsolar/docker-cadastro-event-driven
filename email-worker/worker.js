const amqp = require('amqplib')

const FILA = 'usuario_criado'

async function iniciar() {
  let tentativas = 0
  while (tentativas < 10) {
    try {
      const conn = await amqp.connect(process.env.RABBITMQ_URL)
      const channel = await conn.createChannel()
      await channel.assertQueue(FILA, { durable: true })
      channel.prefetch(1)

      console.log('📧 Email Worker pronto — aguardando eventos...')

      channel.consume(FILA, async (msg) => {
        const evento = JSON.parse(msg.content.toString())
        const { nome, email } = evento.payload

        // Simula o tempo de envio do e-mail (ex: chamada a SendGrid, SES etc.)
        console.log(`📧 [EMAIL] Enviando e-mail de boas-vindas para ${email}...`)
        await new Promise(r => setTimeout(r, 1500))
        console.log(`✅ [EMAIL] E-mail enviado para ${nome} <${email}>`)
        console.log(`   Assunto: "Bem-vindo(a), ${nome}! Sua conta foi criada."`)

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

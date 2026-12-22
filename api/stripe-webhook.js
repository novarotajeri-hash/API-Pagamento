// ============================================================
//  Passeio em Jeri — Webhook do Stripe (cartão internacional)
//  Caminho: /api/stripe-webhook
//
//  Eventos que precisam estar marcados no painel do Stripe:
//   - checkout.session.completed            → pagamento aprovado
//   - checkout.session.async_payment_succeeded → aprovado (pagamentos que demoram)
//   - checkout.session.async_payment_failed    → recusado
//   - payment_intent.payment_failed            → cartão recusado
//
//  No APROVADO: e-mail de confirmação ao cliente + aviso interno + comissão do parceiro
//  No RECUSADO: aviso interno "Pagamento recusado"
//  Os mesmos e-mails do /api/webhook (Mercado Pago).
//
//  Variáveis: STRIPE_WEBHOOK_SECRET (whsec_...), STRIPE_SECRET_KEY, BREVO_API_KEY, EMAIL_FROM,
//             EMAIL_FROM_NAME, EMAIL_EQUIPE, SUPORTE_WHATSAPP
// ============================================================
import crypto from 'crypto';
import { EQUIPE, enviarEmail, montarEmailCliente, montarEmailParceiro, montarEmailInterno } from './_emails.js';
import { enviarCompraGA4 } from './_ga4.js';

// O Stripe assina o corpo EXATO da requisição: precisamos dele cru, antes de virar JSON
export const config = { api: { bodyParser: false } };

async function corpoCru(req) {
  const partes = [];
  for await (const p of req) partes.push(typeof p === 'string' ? Buffer.from(p) : p);
  if (partes.length) return Buffer.concat(partes).toString('utf8');
  if (Buffer.isBuffer(req.body)) return req.body.toString('utf8');
  if (typeof req.body === 'string') return req.body;
  return '';
}

// Confere o cabeçalho Stripe-Signature (t=...,v1=...) com o segredo do webhook
function assinaturaValida(corpo, cabecalho, segredo) {
  if (!cabecalho || !segredo) return false;
  const itens = {};
  String(cabecalho).split(',').forEach(function (par) {
    const i = par.indexOf('=');
    if (i < 0) return;
    const k = par.slice(0, i).trim(), v = par.slice(i + 1).trim();
    (itens[k] = itens[k] || []).push(v);
  });
  const t = itens.t && itens.t[0];
  if (!t || !itens.v1) return false;
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;   // mais de 5 min: recusa
  const esperado = crypto.createHmac('sha256', segredo).update(t + '.' + corpo, 'utf8').digest('hex');
  return itens.v1.some(function (v) {
    const a = Buffer.from(v, 'utf8'), b = Buffer.from(esperado, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  });
}

async function avisar({ aprovado, md, valor, pagamentoId, emailCliente, motivo, sessaoId }) {
  const nome = md.nome || 'Cliente';
  const produto = md.produto_nome || 'Sua reserva';
  const data = md.data || '';
  const pousada = md.pousada || '';
  const codigo = md.referencia || pagamentoId;
  const email = emailCliente || md.email || '';
  const equipe = EQUIPE();

  // 0) Aviso INTERNO (equipe) — aprovado e recusado
  const stInterno = await enviarEmail({
    toEmail: equipe,
    subject: (aprovado ? 'Venda confirmada' : 'Pagamento recusado') + ' (cartão internacional) — ' + produto + (data ? ' — ' + data : ''),
    html: montarEmailInterno({
      aprovado, produto, valor, data,
      horario: md.horario || '', pessoas: md.pessoas || '', direcao: md.direcao || '',
      nome, email, telefone: md.telefone || '', pousada, codigo, pagamentoId,
      idRotulo: 'ID no Stripe',
      metodo: 'Cartão internacional (Stripe)',
      cupom: md.cupom || '', parceiro: md.parceiro || '', comissao: Number(md.comissao) || 0,
      motivo: aprovado ? '' : (motivo || 'recusado'),
    }),
  });
  console.log('Stripe: e-mail interno ->', stInterno, aprovado ? 'aprovado' : 'recusado', codigo);

  if (!aprovado) return;

  // Compra no GA4 pelo servidor (mesmo transaction_id do /obrigado: o id da sessão cs_...)
  await enviarCompraGA4({
    cid: md.ga_cid, sid: md.ga_sid, transactionId: sessaoId || pagamentoId, valor,
    itemId: md.produto_id, itemNome: produto, quantidade: md.pessoas, gateway: 'stripe',
  });

  // 1) Confirmação ao CLIENTE
  if (email) {
    const st = await enviarEmail({
      toEmail: email, toName: nome,
      subject: 'Reserva confirmada — Passeio em Jeri',
      html: montarEmailCliente({ nome, produto, valor, data, pousada, codigo, wpp: process.env.SUPORTE_WHATSAPP || '' }),
    });
    console.log('Stripe: e-mail cliente ->', st, email);
  }

  // 2) Comissão do PARCEIRO
  const comissao = Number(md.comissao) || 0;
  if (md.parceiro_email && comissao > 0) {
    const st = await enviarEmail({
      toEmail: md.parceiro_email, toName: md.parceiro || 'Parceiro',
      subject: 'Você tem comissão a receber — Passeio em Jeri',
      html: montarEmailParceiro({ parceiro: md.parceiro || 'Parceiro', produto, comissao, valorVenda: valor, data, codigo }),
    });
    console.log('Stripe: e-mail parceiro ->', st, md.parceiro_email);
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).send('metodo nao permitido');

  const corpo = await corpoCru(req);
  if (!assinaturaValida(corpo, req.headers['stripe-signature'], process.env.STRIPE_WEBHOOK_SECRET)) {
    console.log('Stripe: assinatura invalida');
    return res.status(400).send('assinatura invalida');
  }

  try {
    const ev = JSON.parse(corpo);
    const obj = (ev.data && ev.data.object) || {};
    console.log('Stripe evento', ev.type, obj.id);

    if (ev.type === 'checkout.session.completed' || ev.type === 'checkout.session.async_payment_succeeded') {
      // cartão: já vem "paid"; se ainda não está pago, espera o async_payment_succeeded
      if (obj.payment_status === 'paid') {
        await avisar({
          aprovado: true,
          md: Object.assign({ referencia: obj.client_reference_id }, obj.metadata || {}),
          valor: (obj.amount_total || 0) / 100,
          pagamentoId: obj.payment_intent || obj.id,
          emailCliente: (obj.customer_details && obj.customer_details.email) || obj.customer_email || '',
          sessaoId: obj.id,
        });
      }
    } else if (ev.type === 'checkout.session.async_payment_failed') {
      await avisar({
        aprovado: false,
        md: Object.assign({ referencia: obj.client_reference_id }, obj.metadata || {}),
        valor: (obj.amount_total || 0) / 100,
        pagamentoId: obj.payment_intent || obj.id,
        motivo: 'pagamento não concluído',
      });
    } else if (ev.type === 'payment_intent.payment_failed') {
      const erro = obj.last_payment_error || {};
      await avisar({
        aprovado: false,
        md: obj.metadata || {},
        valor: (obj.amount || 0) / 100,
        pagamentoId: obj.id,
        motivo: [erro.decline_code || erro.code, erro.message].filter(Boolean).join(' — '),
      });
    }
  } catch (e) {
    console.log('Erro no stripe-webhook:', String(e));
  }

  // 200 para o Stripe não reenviar (o erro fica no log da Vercel)
  return res.status(200).json({ recebido: true });
}

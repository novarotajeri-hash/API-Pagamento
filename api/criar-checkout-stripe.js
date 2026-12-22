// ============================================================
//  Passeio em Jeri — Cartão internacional (Stripe Checkout)
//  Caminho: /api/criar-checkout-stripe   (POST)
//
//  Recebe o mesmo corpo do /api/criar-pagamento (id, pessoas, cupom, nome, email, data,
//  telefone, pousada, direcao...) + lang (pt/en/es/fr) + ref (opcional: reaproveita a
//  referência do pedido numa nova tentativa).
//  Nova tentativa sem os dados no navegador: mande { preference_id, ref, lang } e o pedido
//  é remontado a partir da preferência do Mercado Pago.
//
//  Variáveis: STRIPE_SECRET_KEY, SITE_URL (opcional), MP_ACCESS_TOKEN (já existe)
// ============================================================
import { calcularPedido } from './_precos.js';
import { stripe, metadadosTexto } from './_stripe.js';
import { limparGa } from './_ga4.js';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};
const LOCALES = { pt: 'pt-BR', en: 'en', es: 'es', fr: 'fr' };

// Remonta o pedido a partir da preferência que o Mercado Pago guardou (nova tentativa)
async function pedidoDaPreferencia(prefId) {
  if (!/^[\w-]{6,80}$/.test(String(prefId || ''))) return null;
  const r = await fetch('https://api.mercadopago.com/checkout/preferences/' + encodeURIComponent(prefId), {
    headers: { 'Authorization': 'Bearer ' + process.env.MP_ACCESS_TOKEN },
  });
  if (!r.ok) return null;
  const pf = await r.json();
  const md = pf.metadata || {};
  if (!md.produto_id) return null;
  return {
    id: md.produto_id, pessoas: md.pessoas, cupom: md.cupom, nome: md.nome,
    email: md.email || (pf.payer && pf.payer.email) || '', data: md.data, telefone: md.telefone,
    pousada: md.pousada, horario: md.horario, direcao: md.direcao, voo: md.voo, horario_chegada: md.horario_chegada,
    ref: pf.external_reference || '',
  };
}

export default async function handler(req, res) {
  Object.entries(CORS).forEach(function (e) { res.setHeader(e[0], e[1]); });
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Metodo nao permitido' });

  try {
    let b = req.body || {};
    if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
    const lang = LOCALES[b.lang] ? b.lang : 'pt';

    if (!b.id && b.preference_id) {
      const doMP = await pedidoDaPreferencia(b.preference_id);
      if (!doMP) return res.status(404).json({ erro: 'Pedido nao encontrado' });
      b = Object.assign(doMP, { ref: b.ref || doMP.ref, lang, teste: b.teste === true });
    }

    // Com a chave de TESTE, só abre para quem está testando (site aberto com ?stripe=teste)
   if (!/^(sk|rk)_live_/.test(String(process.env.STRIPE_SECRET_KEY || '')) && b.teste !== true) {
      return res.status(403).json({ erro: 'Cartao internacional ainda em teste' });
    }

    const pd = calcularPedido(b, b.ref);
    if (pd.erro) return res.status(400).json({ erro: pd.erro });

    const SITE = (process.env.SITE_URL || 'https://passeioemjeri.com.br').replace(/\/$/, '');
    const md = metadadosTexto(Object.assign({}, pd.metadata, { referencia: pd.ref, idioma: lang }, limparGa(b.ga_cid, b.ga_sid)));
    const ref = encodeURIComponent(pd.ref);

    const sessao = await stripe('POST', '/checkout/sessions', {
      mode: 'payment',
      locale: LOCALES[lang],
      allowed_payment_method_types: ['card'],   // só cartão (o PIX continua no Mercado Pago)
      line_items: [{
        quantity: 1,
        price_data: {
          currency: 'brl',
          unit_amount: Math.round(pd.total * 100),
          product_data: { name: pd.titulo.slice(0, 250), description: pd.descricao || undefined },
        },
      }],
      customer_email: /\S+@\S+\.\S+/.test(pd.email) ? pd.email : undefined,
      client_reference_id: pd.ref,
      metadata: md,
      payment_intent_data: { description: pd.titulo.slice(0, 250), metadata: md },
      // mesmos destinos do Mercado Pago; o /obrigado consulta o status por /api/stripe-status
      success_url: SITE + '/obrigado?session_id={CHECKOUT_SESSION_ID}&external_reference=' + ref + '&gateway=stripe',
      cancel_url: SITE + '/pagamento-nao-concluido?estado=falha&gateway=stripe&external_reference=' + ref,
    });

    return res.status(200).json({ url: sessao.url, id: sessao.id, total: pd.total, ref: pd.ref });
  } catch (e) {
    console.log('Erro criar-checkout-stripe:', String(e), e.detalhe ? JSON.stringify(e.detalhe).slice(0, 400) : '');
    return res.status(500).json({ erro: 'Falha ao iniciar o pagamento', detalhe: String(e.message || e) });
  }
}

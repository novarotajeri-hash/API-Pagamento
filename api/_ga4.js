// ============================================================
//  Passeio em Jeri — compra confirmada pelo SERVIDOR no GA4 (Measurement Protocol)
//  Usado pelo /api/webhook (Mercado Pago, via _notificar.js) e pelo /api/stripe-webhook.
//  Manda o mesmo "purchase" do /obrigado, com o MESMO transaction_id
//  (Mercado Pago: id do pagamento; Stripe: id da sessão cs_...), então o GA4 não conta duas vezes.
//  Serve para não perder a venda de quem paga e fecha a aba antes de voltar ao site.
//  Não envia nenhum dado pessoal: só o identificador anônimo do navegador (cookie _ga), valor e produto.
//
//  Variável: GA4_API_SECRET  (sem ela, não faz nada)
//  (arquivo com "_" no começo: a Vercel não publica como endereço, só serve para importar)
// ============================================================
const MEDICAO = process.env.GA4_MEASUREMENT_ID || 'G-NQZZYRPVMF';

// Só aceita o formato do cookie do Google (evita lixo vindo do navegador)
export function limparGa(cid, sid) {
  const c = /^\d{5,12}\.\d{9,11}$/.test(String(cid || '')) ? String(cid) : '';
  const s = /^\d{9,11}$/.test(String(sid || '')) ? String(sid) : '';
  return { ga_cid: c, ga_sid: s };
}

export async function enviarCompraGA4({ cid, sid, transactionId, valor, itemId, itemNome, quantidade, gateway }) {
  const segredo = process.env.GA4_API_SECRET;
  if (!segredo) return 'sem_chave';
  const g = limparGa(cid, sid);
  if (!transactionId) return 'sem_transacao';
  // Sem o cookie (navegador bloqueou o GA), usa um id só desta venda: a compra entra no total,
  // mas sem ligação com a visita
  const clientId = g.ga_cid || ('9' + String(transactionId).replace(/\D/g, '').slice(-8).padStart(8, '0') + '.' + Math.floor(Date.now() / 1000));
  const params = {
    transaction_id: String(transactionId),
    value: Number(valor) || 0,
    currency: 'BRL',
    items: [{ item_id: String(itemId || ''), item_name: String(itemNome || 'Passeio').slice(0, 100), quantity: Number(quantidade) || 1, price: Number(valor) || 0 }],
    origem: 'servidor',
    gateway: gateway || '',
    engagement_time_msec: 1,
  };
  if (g.ga_sid) params.session_id = g.ga_sid;
  try {
    const url = 'https://www.google-analytics.com/mp/collect?measurement_id=' + encodeURIComponent(MEDICAO) + '&api_secret=' + encodeURIComponent(segredo);
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_id: clientId, events: [{ name: 'purchase', params }] }),
    });
    console.log('GA4 servidor: purchase', transactionId, '->', r.status, g.ga_cid ? '(com visita)' : '(sem cookie)');
    return r.status;
  } catch (e) {
    console.log('GA4 servidor erro:', String(e));
    return 0;
  }
}

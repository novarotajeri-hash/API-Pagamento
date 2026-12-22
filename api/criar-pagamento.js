// Passeio em Jeri - Backend Mercado Pago - Checkout/Cartao
// Cria a preferencia de pagamento com o VALOR EXATO. Valida cupom no servidor.
// Caminho: /api/criar-pagamento

// Preços, tarifa de Réveillon e cupons ficam em um só lugar: api/_precos.js
import { PASSEIOS, PARCEIROS, precoUnitario } from './_precos.js';
import { limparGa } from './_ga4.js';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export default async function handler(req, res) {
  Object.entries(CORS).forEach(function (e) { res.setHeader(e[0], e[1]); });
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Metodo nao permitido' });

  try {
    const b = req.body || {};
    const id = b.id, pessoas = b.pessoas || 1, cupom = b.cupom || '';
    const nome = b.nome || '', email = b.email || '';
    const data = b.data || '', telefone = b.telefone || '', pousada = b.pousada || '', horario = b.horario || '';
    const direcao = b.direcao || '', voo = b.voo || '', horario_chegada = b.horario_chegada || '';

    const p = PASSEIOS[id];
    if (!p) return res.status(400).json({ erro: 'Passeio invalido' });

    const qtd = p.porPessoa ? Math.max(1, Math.min(20, parseInt(pessoas) || 1)) : 1;
    let total = precoUnitario(id, data) * qtd;
    if (p.transfer && String(direcao).trim().toLowerCase() === 'ida e volta') total *= 2;

    const info = PARCEIROS[String(cupom).trim().toUpperCase()];
    if (info && info.desconto) total = Math.round(total * (1 - info.desconto));
    const comissao = info ? Math.round(total * 0.10) : 0;

    const SITE = process.env.SITE_URL || 'https://passeioemjeri.com.br';

    let titulo = p.nome + (p.porPessoa ? ' (' + qtd + ' pessoa(s))' : '');
    if (p.transfer && direcao) titulo += ' - ' + direcao;

    const desc = [];
    if (data) desc.push('Data: ' + data);
    if (horario) desc.push('Horario: ' + horario);
    if (p.transfer && voo) desc.push('Voo: ' + voo);
    if (p.transfer && horario_chegada) desc.push('Chegada: ' + horario_chegada);
    if (pousada) desc.push('Pousada: ' + pousada);
    if (nome) desc.push('Cliente: ' + nome);
    if (telefone) desc.push('Tel: ' + telefone);

    const preferencia = {
      items: [{ title: titulo, description: desc.join(' | ').slice(0, 240) || undefined, quantity: 1, unit_price: total, currency_id: 'BRL' }],
      payer: { name: nome, email: email },
      back_urls: {
        success: SITE + '/obrigado',
        pending:  SITE + '/pagamento-nao-concluido?estado=pendente',
        failure:  SITE + '/pagamento-nao-concluido?estado=falha',
      },
      auto_return: 'approved',
      external_reference: (p.transfer ? 'transfer' : 'passeio') + '-' + id + '-' + Date.now(),
      metadata: {
        produto_id: id, produto_nome: p.nome, pessoas: qtd,
        direcao: p.transfer ? direcao : undefined,
        voo: p.transfer ? voo : undefined,
        horario_chegada: p.transfer ? horario_chegada : undefined,
        data: data, horario: horario, pousada: pousada, nome: nome, email: email, telefone: telefone,
        cupom: cupom || undefined,
        parceiro: info ? info.parceiro : undefined,
        parceiro_email: info ? (info.email || undefined) : undefined,
        comissao: comissao || undefined, total: total,
        ...limparGa(b.ga_cid, b.ga_sid),
      },
      notification_url: process.env.WEBHOOK_URL || undefined,
    };

    const resp = await fetch('https://api.mercadopago.com/checkout/preferences', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + process.env.MP_ACCESS_TOKEN },
      body: JSON.stringify(preferencia),
    });
    const dr = await resp.json();
    if (!resp.ok) return res.status(502).json({ erro: 'Erro no Mercado Pago', detalhe: dr });

    return res.status(200).json({ url: dr.init_point, sandbox: dr.sandbox_init_point, total: total });
  } catch (e) {
    return res.status(500).json({ erro: 'Falha interna', detalhe: String(e) });
  }
}

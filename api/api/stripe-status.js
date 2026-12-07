// ============================================================
//  Passeio em Jeri — status de um pagamento do Stripe
//  Caminho: /api/stripe-status?id=cs_...   (GET)
//  Responde no mesmo formato do /api/status-pagamento (Mercado Pago),
//  para a página /obrigado funcionar igual: { status, total, external_reference, metadata }
// ============================================================
import { stripe } from './_stripe.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const id = String((req.query && req.query.id) || '');
  if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(id)) return res.status(400).json({ erro: 'id invalido' });

  try {
    const s = await stripe('GET', '/checkout/sessions/' + encodeURIComponent(id));
    let status = 'pending';
    if (s.payment_status === 'paid' || s.payment_status === 'no_payment_required') status = 'approved';
    else if (s.status === 'expired') status = 'cancelled';

    // só o que a página /obrigado mostra (sem e-mail e telefone do cliente)
    const m = s.metadata || {};
    const md = {};
    ['produto_id', 'produto_nome', 'data', 'direcao', 'pessoas', 'pousada', 'referencia'].forEach(function (k) { if (m[k]) md[k] = m[k]; });
    return res.status(200).json({
      status,
      total: s.amount_total != null ? s.amount_total / 100 : null,
      external_reference: s.client_reference_id || md.referencia || '',
      metadata: md,
    });
  } catch (e) {
    return res.status(502).json({ erro: 'Falha ao consultar o Stripe' });
  }
}

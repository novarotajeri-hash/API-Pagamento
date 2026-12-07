// ============================================================
//  Passeio em Jeri — o cartão internacional (Stripe) já está valendo?
//  Caminho: /api/stripe-modo   (GET)  →  { ativo: true | false }
//  ativo = true só quando a chave da Vercel é a REAL (sk_live_...).
//  Com a chave de teste, o site esconde o botão para os clientes
//  (para testar, abra o site com ?stripe=teste no endereço).
// ============================================================
export default function handler(req, res) {
  res.setHeader('Cache-Control', 'public, max-age=60');
  const chave = String(process.env.STRIPE_SECRET_KEY || '');
  return res.status(200).json({ ativo: chave.startsWith('sk_live_') });
}

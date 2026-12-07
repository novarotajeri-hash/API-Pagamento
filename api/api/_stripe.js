// ============================================================
//  Passeio em Jeri — chamadas à API do Stripe, sem biblioteca
//  (nada para instalar: usa fetch, que já existe na Vercel)
//  Variável: STRIPE_SECRET_KEY  (sk_test_... no teste, sk_live_... em produção)
// ============================================================

// Converte { a: { b: 1 }, c: [x, y] } em a[b]=1&c[0]=x&c[1]=y, o formato que o Stripe aceita
function form(obj, prefixo, out) {
  out = out || [];
  Object.keys(obj).forEach(function (k) {
    const v = obj[k];
    if (v === undefined || v === null || v === '') return;
    const chave = prefixo ? prefixo + '[' + k + ']' : k;
    if (typeof v === 'object') form(v, chave, out);
    else out.push(encodeURIComponent(chave) + '=' + encodeURIComponent(String(v)));
  });
  return out.join('&');
}

export async function stripe(metodo, caminho, dados) {
  if (!process.env.STRIPE_SECRET_KEY) throw new Error('STRIPE_SECRET_KEY nao configurada');
  const r = await fetch('https://api.stripe.com/v1' + caminho, {
    method: metodo,
    headers: {
      'Authorization': 'Bearer ' + process.env.STRIPE_SECRET_KEY,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: dados ? form(dados) : undefined,
  });
  const j = await r.json();
  if (!r.ok) {
    const e = new Error((j && j.error && j.error.message) || ('Stripe ' + r.status));
    e.detalhe = j;
    throw e;
  }
  return j;
}

// O Stripe só aceita texto nos metadados (até 500 caracteres cada)
export function metadadosTexto(md) {
  const out = {};
  Object.keys(md || {}).forEach(function (k) {
    const v = md[k];
    if (v === undefined || v === null || v === '') return;
    out[k] = String(v).slice(0, 490);
  });
  return out;
}

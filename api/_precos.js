// ============================================================
//  Passeio em Jeri — tabela de preços e cálculo do pedido
//  Usado pelo pagamento com cartão internacional (Stripe).
//  Mesmos valores, mesmos cupons e a mesma conta do /api/criar-pagamento (Mercado Pago).
//  >>> Ao mudar um preço ou um parceiro, mude TAMBÉM em criar-pagamento.js e criar-pix.js <<<
//  (arquivo com "_" no começo: a Vercel não publica como endereço, só serve para importar)
// ============================================================

export const PASSEIOS = {
  1:  { nome: 'Leste Compartilhado (Jardineira)', preco: 89,  porPessoa: true  },
  2:  { nome: 'Leste de Buggy',                    preco: 499, porPessoa: false },
  3:  { nome: 'Leste de Quadriciclo',              preco: 499, porPessoa: false },
  4:  { nome: 'Oeste Compartilhado (Jardineira)',  preco: 89,  porPessoa: true  },
  5:  { nome: 'Oeste de Buggy',                    preco: 499, porPessoa: false },
  6:  { nome: 'Oeste de Quadriciclo',              preco: 499, porPessoa: false },
  7:  { nome: 'Por do Sol de Buggy',               preco: 220, porPessoa: false },
  8:  { nome: 'Por do Sol de Quadriciclo',         preco: 220, porPessoa: false },
  9:  { nome: 'Privativo Oeste',                   preco: 599, porPessoa: false },
  10: { nome: 'Privativo Leste',                   preco: 599, porPessoa: false },
  11: { nome: 'Extremo Leste',                     preco: 599, porPessoa: false },
  12: { nome: 'Guia Motorista no Seu Carro (Estacionamento incluso)', preco: 150, porPessoa: false },
  13: { nome: 'Estacione em Jijoca + Transfer para Jeri',             preco: 60,  porPessoa: true  },
  14: { nome: 'Transpasseio (Buggy ou Jardineira privativo)',         preco: 599, porPessoa: false },
  15: { nome: 'Por do Sol de Canoa no Guriu',          preco: 699, porPessoa: false },
  16: { nome: 'Passe o dia no Alchymist Beach Club',   preco: 89,  porPessoa: true  },
  17: { nome: 'Passe o dia no Buraco Azul',            preco: 89,  porPessoa: true  },
  18: { nome: 'Passe o dia na Lagoa Azul',             preco: 89,  porPessoa: true  },
  25: { nome: 'Passe o dia no Caraúba Beach',          preco: 89,  porPessoa: true  },
  26: { nome: 'Passe o dia na Casa B&B',               preco: 89,  porPessoa: true  },
  27: { nome: 'Passe o dia na Nova Esperança',         preco: 89,  porPessoa: true  },
  28: { nome: 'Passe o dia no Ponto Raiz',             preco: 89,  porPessoa: true  },
  29: { nome: 'Apoio para Downwind de Kitesurf',       preco: 599, porPessoa: false },
  21: { nome: 'Transfer Fortaleza - Jeri (Privativo)',        preco: 1499, porPessoa: false, transfer: true },
  22: { nome: 'Transfer Fortaleza - Jeri (Compartilhado)',    preco: 449,  porPessoa: true,  transfer: true },
  23: { nome: 'Transfer Jericoacoara - Jeri (Privativo)',     preco: 349,  porPessoa: false, transfer: true },
  24: { nome: 'Transfer Jericoacoara - Jeri (Compartilhado)', preco: 89,   porPessoa: true,  transfer: true },
};

export const PARCEIROS = {
  'PARCEIRO10': { desconto: 0.10, parceiro: 'Parceiro Exemplo', email: '' },
  'FABIO': { desconto: 0.10, parceiro: 'Fabio', email: '' },
  'CAIPIRINHA': { desconto: 0.10, parceiro: 'Caipirinha', email: '' },
};

const txt = (v, max) => String(v == null ? '' : v).trim().slice(0, max || 200);

// Recebe o mesmo corpo que o /api/criar-pagamento recebe e devolve o pedido calculado
// (ou { erro }). refAnterior: reaproveita a referência do pedido quando é uma nova tentativa.
export function calcularPedido(b, refAnterior) {
  b = b || {};
  const id = parseInt(b.id);
  const p = PASSEIOS[id];
  if (!p) return { erro: 'Passeio invalido' };

  const nome = txt(b.nome, 120), email = txt(b.email, 160);
  const data = txt(b.data, 40), telefone = txt(b.telefone, 40), pousada = txt(b.pousada, 160), horario = txt(b.horario, 40);
  const direcao = txt(b.direcao, 40), voo = txt(b.voo, 40), horario_chegada = txt(b.horario_chegada, 40);
  const cupom = txt(b.cupom, 40);

  const qtd = p.porPessoa ? Math.max(1, Math.min(20, parseInt(b.pessoas) || 1)) : 1;
  let total = p.preco * qtd;
  if (p.transfer && direcao.toLowerCase() === 'ida e volta') total *= 2;

  const info = PARCEIROS[cupom.toUpperCase()];
  if (info && info.desconto) total = Math.round(total * (1 - info.desconto));
  const comissao = info ? Math.round(total * 0.10) : 0;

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

  // mesma referência do Mercado Pago: passeio-{id}-{timestamp} / transfer-{id}-{timestamp}
  const prefixo = p.transfer ? 'transfer' : 'passeio';
  const m = String(refAnterior || '').match(/^(passeio|transfer)-(\d+)-(\d{10,15})$/);
  const ref = (m && m[1] === prefixo && parseInt(m[2]) === id) ? refAnterior : prefixo + '-' + id + '-' + Date.now();

  const metadata = {
    produto_id: id, produto_nome: p.nome, pessoas: qtd,
    direcao: p.transfer ? direcao : '', voo: p.transfer ? voo : '', horario_chegada: p.transfer ? horario_chegada : '',
    data, horario, pousada, nome, email, telefone,
    cupom: info ? cupom.toUpperCase() : '',
    parceiro: info ? info.parceiro : '',
    parceiro_email: info ? (info.email || '') : '',
    comissao: comissao || '', total,
  };

  return { p, id, qtd, total, comissao, info, titulo, descricao: desc.join(' | ').slice(0, 240), ref, nome, email, metadata };
}

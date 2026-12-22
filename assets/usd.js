/* ============================================================
   Passeio em Jeri — preço aproximado em dólar (só nas páginas EN/ES/FR)
   A cobrança continua em reais. Para o valor em dólar não ficar defasado,
   a cotação é FIXA e de propósito abaixo da real, e o resultado é arredondado
   PARA CIMA em passos de US$5: o cliente nunca paga mais do que o "≈" mostrado.
   Para mudar a cotação, troque só a TAXA abaixo (também vale para a home).
   ============================================================ */
(function () {
  var TAXA = 5.20;   // R$ por US$ usada no cálculo (dez/2026: mercado ~R$5,77)
  var PASSO = 5;     // arredonda para cima de US$5 em US$5

  function usdAprox(reais) {
    var r = Number(reais) || 0;
    if (r <= 0) return 0;
    return Math.ceil(r / TAXA / PASSO) * PASSO;
  }
  window.usdAprox = usdAprox;

  var lang = (document.documentElement.lang || 'pt').slice(0, 2).toLowerCase();
  if (lang === 'pt') return;   // em português não mostra

  var NOTA = { en: 'charged in BRL', es: 'cobrado en reales (BRL)', fr: 'débité en réais (BRL)' }[lang] || 'charged in BRL';
  var DICA = { en: 'Approximate value. Payment is charged in Brazilian reais (BRL).',
               es: 'Valor aproximado. El pago se cobra en reales brasileños (BRL).',
               fr: 'Valeur approximative. Le paiement est débité en réais brésiliens (BRL).' }[lang] || '';

  function reaisDe(el) {
    var m = (el.textContent || '').replace(/\./g, '').match(/R\$\s?(\d+)/);
    return m ? Number(m[1]) : 0;
  }
  function span(cls, txt) {
    var s = document.createElement('span');
    s.className = cls; s.textContent = txt; if (DICA) s.title = DICA;
    return s;
  }

  function decorar() {
    if (document.getElementById('usd-estilo')) return;
    var st = document.createElement('style');
    st.id = 'usd-estilo';
    st.textContent = '.usd{display:block;font-family:"DM Sans",sans-serif;font-size:.72rem;color:rgba(253,240,220,.6);white-space:nowrap;letter-spacing:0}' +
      '.preco-usd{display:block;font-size:.8rem;color:rgba(253,240,220,.7);margin-top:.15rem}' +
      '.rel-usd{opacity:.75}';
    document.head.appendChild(st);

    // preço grande do topo da página do passeio
    document.querySelectorAll('.preco').forEach(function (el) {
      var v = usdAprox(reaisDe(el)); if (!v) return;
      var alvo = el.parentNode.querySelector('.preco-nota') || el;
      alvo.parentNode.insertBefore(span('preco-usd', '≈ US$' + v + ' · ' + NOTA), alvo.nextSibling);
    });
    // tabelas de comparação
    document.querySelectorAll('.t-preco').forEach(function (el) {
      var v = usdAprox(reaisDe(el)); if (!v) return;
      el.appendChild(span('usd', '≈ US$' + v));
    });
    // cartões "outros passeios"
    document.querySelectorAll('.rel-txt > span').forEach(function (el) {
      var v = usdAprox(reaisDe(el)); if (!v) return;
      el.appendChild(span('rel-usd', ' · ≈ US$' + v));
    });
  }
  window.usdDecorar = decorar;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', decorar);
  else decorar();
})();

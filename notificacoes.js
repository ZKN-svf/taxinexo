// Veloster Capital — notificações do app (depósito, saque e bônus)
(function () {
  'use strict';

  var DB_BASE = 'https://taxinexo-webhook.gabrielrobin63.workers.dev/db';
  var KEY_PERGUNTA = 'veloster_notif_pergunta';
  var KEY_BLOQUEIO = 'veloster_notif_bloqueada_ate';
  var KEY_TX_VISTAS = 'veloster_notif_tx_vistas';
  var DIAS = 7;

  function suportado() {
    return 'Notification' in window && 'serviceWorker' in navigator;
  }

  function permissaoPadrao() {
    return suportado() && Notification.permission === 'default';
  }

  function pedirPermissao() {
    if (!suportado()) return Promise.resolve('unsupported');
    return Promise.resolve(Notification.requestPermission()).then(function (p) {
      try { localStorage.setItem(KEY_PERGUNTA, p); } catch (e) {}
      var card = document.getElementById('notifPermissaoCard');
      if (card) card.hidden = true;
      return p;
    }).catch(function () { return 'error'; });
  }

  function mostrar(titulo, texto, tag) {
    try {
      if (!suportado() || Notification.permission !== 'granted') return;
      var opcoes = {
        body: String(texto || ''),
        icon: '/icons/icon-192.png',
        badge: '/icons/icon-192.png',
        tag: String(tag || 'veloster'),
        data: { url: '/cliente' }
      };
      navigator.serviceWorker.ready.then(function (reg) {
        return reg.showNotification(String(titulo), opcoes);
      }).catch(function () {
        try { new Notification(String(titulo), opcoes); } catch (e) {}
      });
    } catch (e) {}
  }

  function bloqueado() {
    try {
      var ate = Number(localStorage.getItem(KEY_BLOQUEIO) || 0);
      return !!ate && Date.now() < ate;
    } catch (e) { return false; }
  }

  function bloquear() {
    try { localStorage.setItem(KEY_BLOQUEIO, String(Date.now() + DIAS * 86400000)); } catch (e) {}
  }

  function criarCard() {
    if (document.getElementById('notifPermissaoCard')) return;
    var card = document.createElement('div');
    card.id = 'notifPermissaoCard';
    card.className = 'notif-perm-card';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', 'Ativar notificações');
    card.innerHTML =
      '<div class="notif-perm-ico" aria-hidden="true">&#128276;</div>' +
      '<div class="notif-perm-txt"><strong>Ativar notificações?</strong>' +
      '<small>Receba avisos de depósito, saque e bônus no seu celular.</small></div>' +
      '<button type="button" class="notif-perm-ok" id="notifPermAtivar">Ativar</button>' +
      '<button type="button" class="notif-perm-x" id="notifPermFechar" aria-label="Fechar">&times;</button>';
    document.body.appendChild(card);
    document.getElementById('notifPermAtivar').addEventListener('click', function () { pedirPermissao(); });
    document.getElementById('notifPermFechar').addEventListener('click', function () {
      bloquear();
      card.hidden = true;
    });
  }

  function perguntar() {
    if (!permissaoPadrao() || bloqueado()) return;
    if (!/\/cliente(\.html)?\/?$/i.test(location.pathname)) return;
    criarCard();
    var card = document.getElementById('notifPermissaoCard');
    if (card) {
      card.hidden = false;
      requestAnimationFrame(function () { card.classList.add('visivel'); });
    }
  }

  // Acompanha mudanças de status dos saques enquanto o app está aberto.
  async function vigiarSaques() {
    try {
      var token = localStorage.getItem('token_taxinexo') || '';
      var u = JSON.parse(localStorage.getItem('usuario_taxinexo') || 'null');
      if (!token || !u || !u.id) return;
      var h = { Authorization: 'Bearer ' + token };
      var idxResp = await fetch(DB_BASE + '/saques_usuario/' + encodeURIComponent(u.id), { headers: h, cache: 'no-store' });
      var idx = await idxResp.json().catch(function () { return {}; });
      var keys = Object.keys((idx && idx.data) || {});
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        var r = await fetch(DB_BASE + '/saques/' + encodeURIComponent(k), { headers: h, cache: 'no-store' });
        var j = await r.json().catch(function () { return {}; });
        var s = j && j.data;
        if (!s) continue;
        var st = String(s.status || '').toLowerCase();
        var anterior = localStorage.getItem('veloster_saque_status_' + k);
        if (anterior && anterior !== st && (st === 'pago' || st === 'falha')) {
          mostrar(st === 'pago' ? 'Saque pago!' : 'Saque recusado',
            st === 'pago' ? 'Seu PIX de R$ ' + Number(s.valor_liquido || 0).toFixed(2).replace('.', ',') + ' foi pago.' : 'O saque foi recusado e o valor voltou ao saldo.',
            'saque-' + k);
        }
        if (st) localStorage.setItem('veloster_saque_status_' + k, st);
      }
    } catch (e) {}
  }

  // Avisa sobre transações novas: depósito aprovado, saque solicitado e
  // bônus (inclusive crédito manual feito pelo admin).
  async function vigiarTransacoes() {
    try {
      var token = localStorage.getItem('token_taxinexo') || '';
      var u = JSON.parse(localStorage.getItem('usuario_taxinexo') || 'null');
      if (!token || !u || !u.id) return;
      var h = { Authorization: 'Bearer ' + token };
      var idxResp = await fetch(DB_BASE + '/transacoes_usuario/' + encodeURIComponent(u.id), { headers: h, cache: 'no-store' });
      var idx = await idxResp.json().catch(function () { return {}; });
      var keys = Object.keys((idx && idx.data) || {});
      var cru = localStorage.getItem(KEY_TX_VISTAS);
      if (cru == null) {
        localStorage.setItem(KEY_TX_VISTAS, JSON.stringify(keys.slice(-100)));
        return;
      }
      var vistas = [];
      try { vistas = JSON.parse(cru) || []; } catch (e) { vistas = []; }
      var novas = keys.filter(function (k) { return vistas.indexOf(k) < 0; });
      var titulos = { deposito: 'Depósito recebido', saque: 'Saque solicitado', bonus: 'Bônus creditado' };
      for (var i = 0; i < novas.length; i++) {
        var k = novas[i];
        var r = await fetch(DB_BASE + '/transacoes/' + encodeURIComponent(k), { headers: h, cache: 'no-store' });
        var j = await r.json().catch(function () { return {}; });
        var tx = j && j.data;
        if (!tx) continue;
        var st = String(tx.status || '').toLowerCase();
        if (!['aprovada', 'pago', 'completed'].includes(st)) continue;
        if (!titulos[tx.tipo]) continue;
        var valor = Number(tx.valor || 0).toFixed(2).replace('.', ',');
        mostrar(titulos[tx.tipo], 'R$ ' + valor + (tx.observacao ? ' — ' + tx.observacao : ''), 'tx-' + k);
      }
      var todas = [];
      vistas.concat(keys).forEach(function (k) { if (todas.indexOf(k) < 0) todas.push(k); });
      localStorage.setItem(KEY_TX_VISTAS, JSON.stringify(todas.slice(-100)));
    } catch (e) {}
  }

  function init() {
    setTimeout(perguntar, 2200);
    setInterval(vigiarSaques, 15000);
    setInterval(vigiarTransacoes, 10000);
    vigiarSaques();
    vigiarTransacoes();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.VelosterNotify = {
    pedir: pedirPermissao,
    mostrar: mostrar,
    permissaoPadrao: permissaoPadrao
  };
})();

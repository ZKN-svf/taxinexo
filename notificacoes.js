// Veloster Capital — notificações do app (depósito, saque e bônus)
(function () {
  'use strict';

  var DB_BASE = 'https://taxinexo-webhook.gabrielrobin63.workers.dev/db';
  var API_BASE = 'https://taxinexo-webhook.gabrielrobin63.workers.dev';
  var VAPID_PUBLIC_KEY = 'BCO0-39WY2UV8GBgW60SxqdAHT9RXkzA5olt8ZSA7jltqbUGIMwG5bv6D6g4Gfle1_1-CyBMnf3MuoIvCa4C_Yk';
  var KEY_PERGUNTA = 'veloster_notif_pergunta';
  var KEY_BLOQUEIO = 'veloster_notif_bloqueada_ate';
  var KEY_TX_VISTAS = 'veloster_notif_tx_vistas';
  var KEY_ULTIMA = 'veloster_notif_ultima';
  var DIAS = 7;

  function suportado() {
    return 'Notification' in window && 'serviceWorker' in navigator;
  }

  function permissaoPadrao() {
    return suportado() && Notification.permission === 'default';
  }

  function urlB64ToUint8Array(base64String) {
    var padding = '='.repeat((4 - base64String.length % 4) % 4);
    var base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    var raw = atob(base64);
    var output = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; ++i) output[i] = raw.charCodeAt(i);
    return output;
  }

  function enviarSubscricao(sub, token) {
    return fetch(API_BASE + '/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ subscription: sub.toJSON() }),
    }).then(function (r) { return r.ok; }).catch(function () { return false; });
  }

  // Primeiro verifica se JÁ existe inscrição — mesmo que o navegador
  // reporte a permissão como "denied". Só depois tenta criar uma nova.
  function registrarPush() {
    try {
      if (!suportado()) return Promise.resolve(false);
      var token = localStorage.getItem('token_taxinexo') || '';
      if (!token) return Promise.resolve(false);
      return navigator.serviceWorker.ready.then(function (reg) {
        if (!reg.pushManager) return false;
        return reg.pushManager.getSubscription().then(function (sub) {
          if (sub) return enviarSubscricao(sub, token);
          if (Notification.permission !== 'granted') return false;
          return reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlB64ToUint8Array(VAPID_PUBLIC_KEY),
          }).then(function (novo) { return enviarSubscricao(novo, token); });
        });
      }).catch(function () { return false; });
    } catch (e) { return Promise.resolve(false); }
  }

  function pedirPermissao() {
    if (!suportado()) return Promise.resolve('unsupported');
    return Promise.resolve(Notification.requestPermission()).then(function (p) {
      try { localStorage.setItem(KEY_PERGUNTA, p); } catch (e) {}
      var card = document.getElementById('notifPermissaoCard');
      if (card) card.hidden = true;
      if (p === 'granted') return registrarPush().then(function () { return p; });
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
      '<div class="notif-perm-ico" aria-hidden="true"><span class="ico-sino" aria-hidden="true"></span></div>' +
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

  // Card padronizado do site, no lugar de alert().
  function mostrarStatus(titulo, mensagem) {
    var antigo = document.getElementById('notifStatusCard');
    if (antigo) antigo.remove();
    var card = document.createElement('div');
    card.id = 'notifStatusCard';
    card.className = 'notif-perm-card';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', titulo);
    card.innerHTML =
      '<div class="notif-perm-ico" aria-hidden="true"><span class="ico-sino" aria-hidden="true"></span></div>' +
      '<div class="notif-perm-txt"><strong>' + String(titulo).replace(/</g, '&lt;') + '</strong>' +
      '<small>' + String(mensagem).replace(/</g, '&lt;') + '</small></div>' +
      '<button type="button" class="notif-perm-x" id="notifStatusFechar" aria-label="Fechar">&times;</button>';
    document.body.appendChild(card);
    card.hidden = false;
    requestAnimationFrame(function () { card.classList.add('visivel'); });
    document.getElementById('notifStatusFechar').addEventListener('click', function () {
      card.classList.remove('visivel');
      setTimeout(function () { card.remove(); }, 260);
    });
  }

  function noClienteLogado() {
    return /\/cliente(\.html)?\/?$/i.test(location.pathname) &&
      !!localStorage.getItem('token_taxinexo') &&
      !!localStorage.getItem('usuario_taxinexo');
  }

  // Sino discreto: só ativa as notificações, e só no painel do cliente.
  function criarSino() {
    if (!noClienteLogado()) return;
    if (document.getElementById('notifBell')) return;
    var btn = document.createElement('button');
    btn.id = 'notifBell';
    btn.className = 'notif-bell';
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Ativar notificações');
    btn.innerHTML = '<span aria-hidden="true"><span class="ico-sino" aria-hidden="true"></span></span>';
    btn.addEventListener('click', function () {
      if (!suportado()) {
        mostrarStatus('Notificações', 'Abra o aplicativo pelo Chrome no celular para ativar as notificações.');
        return;
      }
      registrarPush().then(function (ativo) {
        if (ativo) {
          mostrarStatus('Tudo certo', 'Notificações ativadas neste dispositivo.');
          return;
        }
        if (Notification.permission === 'default') {
          pedirPermissao();
          return;
        }
        if (Notification.permission === 'granted') {
          mostrarStatus('Quase lá', 'Não foi possível registrar este dispositivo. Verifique sua conexão e toque no sino novamente.');
          return;
        }
        var ios = /iPad|iPhone|iPod/.test(navigator.userAgent || '') ||
          (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
        mostrarStatus(
          'Notificações desativadas',
          ios ? 'Ative em Ajustes → Notificações → Veloster Capital.' : 'Ative no Chrome: ⋮ → Configurações → Notificações do site → Veloster Capital → Permitir.'
        );
      });
    });
    document.body.appendChild(btn);
  }

  async function vigiarNotificacoes() {
    try {
      criarSino();
      var token = localStorage.getItem('token_taxinexo') || '';
      if (!token) return;
      var h = { Authorization: 'Bearer ' + token };
      var r = await fetch(DB_BASE + '/notificacoes', { headers: h, cache: 'no-store' });
      var j = await r.json().catch(function () { return {}; });
      var itens = (j && j.data) || {};
      var lista = Object.keys(itens).map(function (k) {
        var n = itens[k] || {};
        return { key: k, titulo: n.titulo || 'Veloster Capital', texto: n.texto || '', criado_em: n.criado_em || '', ts: Date.parse(n.criado_em || '') || 0 };
      }).filter(function (x) { return x.ts > 0; }).sort(function (a, b) { return b.ts - a.ts; }).slice(0, 50);

      var ultima = localStorage.getItem(KEY_ULTIMA);
      var agora = Date.now();
      var novas;
      if (!ultima) {
        novas = lista.filter(function (x) { return agora - x.ts < 2 * 86400000; }).slice(0, 3);
        localStorage.setItem(KEY_ULTIMA, new Date().toISOString());
      } else {
        var limite = Date.parse(ultima);
        novas = lista.filter(function (x) { return x.ts > limite; }).slice(0, 5);
      }
      novas.forEach(function (x) {
        mostrar(x.titulo, x.texto, 'admin-' + x.key);
      });
      if (novas.length) {
        localStorage.setItem(KEY_ULTIMA, new Date(Math.max.apply(null, novas.map(function (x) { return x.ts; }))).toISOString());
      }
    } catch (e) {}
  }

  function init() {
    if (suportado() && Notification.permission === 'granted') registrarPush();
    setTimeout(perguntar, 2200);
    setInterval(vigiarSaques, 15000);
    setInterval(vigiarTransacoes, 10000);
    setInterval(vigiarNotificacoes, 15000);
    vigiarSaques();
    vigiarTransacoes();
    vigiarNotificacoes();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.VelosterNotify = {
    pedir: pedirPermissao,
    mostrar: mostrar,
    permissaoPadrao: permissaoPadrao
  };
})();

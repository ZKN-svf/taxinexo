// Veloster Capital — aviso discreto para instalar o PWA.
// Some quando o site estiver rodando como app, quando o usuário fechar
// ou quando ele já tiver instalado pelo prompt do navegador.
(function () {
  'use strict';

  var KEY_CLOSED = 'veloster_app_banner_fechado_em';
  var KEY_INSTALADO = 'veloster_app_instalado';
  var DIAS = 7;
  var promptEvent = null;

  function jaInstalado() {
    try {
      if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
      if (window.navigator.standalone === true) return true;
      if (localStorage.getItem(KEY_INSTALADO) === '1') return true;
      if (document.referrer && document.referrer.indexOf('android-app://') === 0) return true;
    } catch (e) {}
    return false;
  }

  function foiFechado() {
    try {
      var v = Number(localStorage.getItem(KEY_CLOSED) || 0);
      return !!v && Date.now() - v < DIAS * 86400000;
    } catch (e) { return false; }
  }

  function marcarFechado() {
    try { localStorage.setItem(KEY_CLOSED, String(Date.now())); } catch (e) {}
  }

  function marcarInstalado() {
    try { localStorage.setItem(KEY_INSTALADO, '1'); } catch (e) {}
  }

  function esconder() {
    var box = document.getElementById('appInstallBanner');
    if (!box) return;
    box.classList.remove('visivel');
    setTimeout(function () { box.hidden = true; }, 260);
  }

  function criar() {
    if (document.getElementById('appInstallBanner')) return;
    var box = document.createElement('div');
    box.id = 'appInstallBanner';
    box.className = 'app-install-banner';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Instalar aplicativo Veloster Capital');
    box.innerHTML =
      '<img src="/icons/icon-192.png" alt="" class="app-install-ico">' +
      '<div class="app-install-txt">' +
      '<strong>Leve a Veloster com você</strong>' +
      '<small>Instale o app e acompanhe tudo pela tela inicial.</small>' +
      '</div>' +
      '<button type="button" class="app-install-btn" id="appInstallBtn">Instalar</button>' +
      '<button type="button" class="app-install-close" id="appInstallClose" aria-label="Fechar aviso">&times;</button>';
    document.body.appendChild(box);

    document.getElementById('appInstallClose').addEventListener('click', function () {
      marcarFechado();
      esconder();
    });

    document.getElementById('appInstallBtn').addEventListener('click', instalar);
  }

  function instrucoes() {
    var ios = /iPad|iPhone|iPod/.test(navigator.userAgent || '');
    window.alert(ios
      ? 'No iPhone: Safari → Compartilhar → Adicionar à Tela de Início.'
      : 'No Android: Chrome → menu ⋮ → Instalar app.');
    marcarFechado();
    esconder();
  }

  function instalar() {
    if (promptEvent) {
      try { promptEvent.prompt(); }
      catch (e) { instrucoes(); return; }
      Promise.resolve(promptEvent.userChoice).then(function (choice) {
        if (choice && choice.outcome === 'accepted') {
          marcarInstalado();
          promptEvent = null;
          var mini = document.getElementById('appInstallMini');
          if (mini) mini.hidden = true;
        } else {
          // Cancelou: mantém o evento para o próximo clique mostrar o botão nativo outra vez.
          marcarFechado();
        }
        esconder();
      }).catch(function () {
        marcarFechado();
        esconder();
      });
      return;
    }
    var ios = /iPad|iPhone|iPod/.test(navigator.userAgent || '');
    window.alert(ios
      ? 'No iPhone: Safari → Compartilhar → Adicionar à Tela de Início.'
      : 'No Android: Chrome → menu ⋮ → Instalar app.');
    marcarFechado();
    esconder();
  }

  function criarMini() {
    var clienteLogado = /\/cliente(\.html)?\/?$/i.test(location.pathname) &&
      !!localStorage.getItem('token_taxinexo') &&
      !!localStorage.getItem('usuario_taxinexo');
    if (!clienteLogado) return;
    if (jaInstalado()) return;
    if (document.getElementById('appInstallMini')) return;
    var btn = document.createElement('button');
    btn.id = 'appInstallMini';
    btn.className = 'app-install-mini';
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Instalar aplicativo');
    btn.title = 'Instalar aplicativo';
    btn.innerHTML = '<img src="/icons/icon-192.png" alt="" class="app-install-mini-ico">';
    btn.addEventListener('click', function () {
      criar();
      var box = document.getElementById('appInstallBanner');
      if (!box) return;
      box.hidden = false;
      requestAnimationFrame(function () { box.classList.add('visivel'); });
    });
    document.body.appendChild(btn);
  }

  function mostrar() {
    if (/^\/admin(\.html)?\/?$/i.test(location.pathname)) return;
    if (jaInstalado() || foiFechado()) return;
    criar();
    var box = document.getElementById('appInstallBanner');
    if (!box) return;
    box.hidden = false;
    requestAnimationFrame(function () { box.classList.add('visivel'); });
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    promptEvent = e;
    window.__velosterInstallEvent = e;
    mostrar();
  });

  function init() { criarMini(); setTimeout(mostrar, 1400); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

/* Visita de celular: manda para o app dedicado (app.fullgas.app.br). Arquivo
   PRECISA ser externo (não um <script> inline no HTML): o CSP do site
   (script-src 'self', sem 'unsafe-inline' — ver fullgas.conf) bloqueia
   silenciosamente qualquer script colado direto na página, e foi exatamente
   isso que impedia o redirecionamento de rodar (corrigido em 17/12/2026).
   Carregado cedo, sem defer/async, para decidir antes de qualquer outra
   coisa aparecer na tela.
   "?desktop=1" ou o cookie fg_desktop guardam a escolha de quem prefere
   continuar no site completo pelo celular. */
(function () {
  try {
    var qs = new URLSearchParams(location.search);
    if (qs.get('desktop') === '1') {
      document.cookie = 'fg_desktop=1; path=/; max-age=' + (60 * 60 * 24 * 30);
      return;
    }
    if (document.cookie.indexOf('fg_desktop=1') !== -1) return;
    var ua = navigator.userAgent || '';
    var celular = /Android.*Mobile|iPhone|iPod|Windows Phone|BlackBerry/i.test(ua);
    if (!celular) return;
    location.replace('https://app.fullgas.app.br/');
  } catch (e) {}
})();

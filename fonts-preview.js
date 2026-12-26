/* PREVIEW ONLY: compare font directions. Never part of the published site. */
(function () {
  var sets = {
    a: ['Current', 'Playfair Display + Inter'],
    b: ['Nordic', 'Hanken Grotesk + Geist Mono'],
    c: ['Character', 'Familjen Grotesk'],
    d: ['Modern serif', 'Instrument Serif + Hanken Grotesk']
  };
  var html = document.documentElement;
  var l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=Hanken+Grotesk:ital,wght@0,400;0,500;1,400&family=Geist+Mono:wght@400&family=Familjen+Grotesk:ital,wght@0,400;0,500;1,400&family=Instrument+Serif&display=swap';
  document.head.appendChild(l);
  var labels = ['.caption', '.navbar__link', '.navbar__mobile-link', '.announcement-bar', 'h2:not(.post-body__heading)', '.btn', '.hero__label', '.skills__group-label', '.contact__link-label', '.project-card__tags', '.project-card__link', '.article-card__link', '.cv-skills__tag'];
  function lab(k, css) { return labels.map(function (s) { return 'html[data-font="' + k + '"] ' + s; }).join(',') + '{' + css + '}'; }
  var big = '.navbar__logo,.hero__title,h1,.project-card__title,.work-row__title,.article-card__title,.contact__link-value,.risk-result strong';
  function dis(k, css) { return big.split(',').map(function (s) { return 'html[data-font="' + k + '"] ' + s; }).join(',') + '{' + css + '}'; }
  var st = document.createElement('style');
  st.textContent =
    'html[data-font="b"]{--font-serif:"Hanken Grotesk",sans-serif;--font-sans:"Hanken Grotesk",sans-serif;--weight-light:400}' +
    dis('b', 'font-weight:500;letter-spacing:-.035em') + lab('b', 'font-family:"Geist Mono",monospace;letter-spacing:.01em;font-size:12px') +
    'html[data-font="c"]{--font-serif:"Familjen Grotesk",sans-serif;--font-sans:"Familjen Grotesk",sans-serif;--weight-light:400;--text-body:17px;--text-sm:15px}' +
    dis('c', 'font-weight:500;letter-spacing:-.035em') + lab('c', 'letter-spacing:.05em;font-size:12px') +
    'html[data-font="d"]{--font-serif:"Instrument Serif",serif;--font-sans:"Hanken Grotesk",sans-serif;--weight-light:400;--text-h1:clamp(48px,7.2vw,104px)}' +
    dis('d', 'letter-spacing:-.02em') + lab('d', 'font-family:"Geist Mono",monospace;letter-spacing:.01em;font-size:12px') +
    'html[data-font="b"] .navbar__logo,html[data-font="c"] .navbar__logo{font-size:clamp(20px,2.2vw,28px)}' +
    '#fp{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:999;display:flex;background:#fff;border:1px solid #111;font:400 13px/1.25 Arial,sans-serif;max-width:calc(100vw - 24px)}' +
    '#fp button{all:unset;box-sizing:border-box;cursor:pointer;padding:10px 16px;color:#111;border-left:1px solid #ddd}#fp button:first-child{border:0}#fp small{display:block;font-size:11px;color:#666;white-space:nowrap}' +
    '#fp button[aria-pressed=true]{background:#FF2000;color:#000}#fp button[aria-pressed=true] small{color:#000}#fp button:focus-visible{outline:2px solid #1400FF}' +
    '@media(max-width:900px){#fp small{display:none}#fp button{padding:10px 12px}}';
  document.head.appendChild(st);
  var q = new URLSearchParams(location.search).get('font'), cur = q;
  if (!cur) { try { cur = localStorage.getItem('font-preview'); } catch (_) {} }
  if (!sets[cur]) cur = 'a';
  function set(k) {
    cur = k; html.setAttribute('data-font', k);
    try { localStorage.setItem('font-preview', k); } catch (_) {}
    document.querySelectorAll('#fp button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.k === k)); });
  }
  set(cur);
  document.addEventListener('DOMContentLoaded', function () {
    var bar = document.createElement('div'); bar.id = 'fp'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Compare fonts');
    Object.keys(sets).forEach(function (k, i) {
      var b = document.createElement('button'); b.type = 'button'; b.dataset.k = k;
      b.innerHTML = (i + 1) + '. ' + sets[k][0] + '<small>' + sets[k][1] + '</small>';
      b.addEventListener('click', function () { set(k); });
      bar.appendChild(b);
    });
    document.body.appendChild(bar); set(cur);
  });
})();

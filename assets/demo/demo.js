/*
 * Simulador de la VISTA PREVIA estática (no se usa en el sitio real).
 *
 * - Cargar: el formulario guarda la publicación en localStorage (con fotos
 *   reducidas a 800 px) como "pendiente" o "borrador".
 * - Panel admin: login SIMULADO (admin / admin), aprobar, rechazar, pausar,
 *   marcar vendida/alquilada y eliminar.
 * - Catálogo: las publicaciones aprobadas aparecen en su sección
 *   (Comprar · Lotes · Alquilar) y tienen su ficha en /propiedad/?id=N.
 *
 * Los datos viven solo en el navegador de quien los carga. Todo el texto del
 * usuario se inserta con textContent (nunca innerHTML).
 */
(() => {
  'use strict';

  const C = window.PDA_CATALOG;
  const html = document.documentElement;
  const ROOT = html.dataset.previewRoot || './';
  const PAGE = html.dataset.previewPage || '';
  const KEY = 'pdaDemo:v1';
  const AKEY = 'pdaDemo:admin';
  const PUBLICOS = ['activa', 'reservada', 'vendida', 'alquilada'];
  const ESTADOS = {
    borrador: 'Borrador', pendiente: 'Pendiente', activa: 'Publicada', reservada: 'Reservada',
    vendida: 'Vendida', alquilada: 'Alquilada', rechazada: 'Rechazada', pausada: 'Pausada',
  };

  // ---------------------------------------------------------------- datos
  const load = () => {
    try {
      const db = JSON.parse(localStorage.getItem(KEY));
      if (db && Array.isArray(db.props)) return db;
    } catch (e) { /* datos corruptos: se empieza de cero */ }
    return { nextId: 1, props: [] };
  };
  const save = (db) => {
    try {
      localStorage.setItem(KEY, JSON.stringify(db));
      return true;
    } catch (e) {
      window.alert('No hay más espacio en este navegador para la demo. Borrá alguna publicación (o sus fotos) desde el panel admin.');
      return false;
    }
  };
  const isAdmin = () => sessionStorage.getItem(AKEY) === '1';

  // ---------------------------------------------------------------- DOM
  const el = (tag, props = {}, ...children) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : String(v));
    }
    for (const c of children.flat()) {
      if (c === null || c === undefined || c === false) continue;
      n.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return n;
  };
  const icon = (name, cls = 'icon') => {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', cls);
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS(ns, 'use');
    use.setAttribute('href', ROOT + 'assets/img/icons.svg#' + name);
    svg.append(use);
    return svg;
  };

  // ---------------------------------------------------------------- formatos (espejo de Services\Catalog)
  const num = (v) => {
    if (v === null || v === undefined) return null;
    const s = String(v).trim().replace(/\./g, '').replace(',', '.');
    if (s === '') return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  };
  const miles = (n, dec = 0) => Number(n).toLocaleString('es-AR', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  const money = (a, cur) => (a === null || a === undefined || Number.isNaN(Number(a)) ? 'Consultar precio' : (cur === 'ARS' ? '$ ' : 'USD ') + miles(Math.round(a)));
  const area = (m2) => (m2 ? miles(m2, Number.isInteger(m2) ? 0 : 1) + ' m²' : '');
  const plural = (n, uno, varios) => (n ? n + ' ' + (n === 1 ? uno : varios) : '');
  const tipo = (t) => C.tipos[t] || 'Propiedad';
  const seccion = (p) => (p.operacion === 'alquiler' ? 'alquilar' : p.tipo === 'lote' ? 'lotes' : 'comprar');
  const operacion = (p) => (p.operacion !== 'alquiler' ? 'en venta'
    : C.modalidades[p.modalidad_alquiler] ? 'en alquiler ' + C.modalidades[p.modalidad_alquiler].toLowerCase() : 'en alquiler');
  const precio = (p) => {
    if (p.precio_a_consultar) return 'Consultar precio';
    const t = money(p.precio, p.moneda);
    return p.operacion === 'alquiler' && C.periodos[p.precio_periodo] && t !== 'Consultar precio' ? t + ' / ' + C.periodos[p.precio_periodo] : t;
  };
  const precioLabel = (p) => {
    if (p.operacion !== 'alquiler') return 'Precio de venta';
    return { noche: 'Precio por noche', semana: 'Precio por semana', quincena: 'Precio por quincena',
      mes: p.modalidad_alquiler === 'anual' ? 'Alquiler mensual' : 'Precio por mes' }[p.precio_periodo] || 'Precio del alquiler';
  };
  const medidas = (f, d) => (f && d ? miles(f, Number.isInteger(f) ? 0 : 1) + ' × ' + miles(d, Number.isInteger(d) ? 0 : 1) + ' m' : '');
  const fecha = (iso) => (iso ? new Date(iso).toLocaleDateString('es-AR') : '');
  const badgeEstado = (e) => ({ reservada: 'Reservada', vendida: 'Vendida', alquilada: 'Alquilada' }[e] || null);
  const fichaUrl = (p) => ROOT + 'propiedad/?id=' + encodeURIComponent(p.id);

  // ---------------------------------------------------------------- tarjeta (espejo de partials/property-card.php)
  const card = (p) => {
    const esLote = p.tipo === 'lote';
    const badge = badgeEstado(p.estado);
    const media = p.fotos && p.fotos[0]
      ? el('img', { src: p.fotos[0], width: 600, height: 432, alt: p.titulo, loading: 'lazy' })
      : el('div', { class: 'card__placeholder card__placeholder--' + (esLote ? 'lote' : 'lago'), role: 'img', 'aria-label': 'Sin fotos' }, icon(esLote ? 'lot' : 'home', 'icon icon--xl'));
    const facts = [];
    if (p.sup_lote_m2) facts.push([esLote ? 'lot' : 'lot', area(p.sup_lote_m2)]);
    if (esLote && medidas(p.frente_m, p.fondo_m)) facts.push(['ruler', medidas(p.frente_m, p.fondo_m)]);
    if (!esLote && p.capacidad_personas) facts.push(['users', plural(p.capacidad_personas, 'persona', 'personas')]);
    if (!esLote && p.sup_cubierta_m2 && !p.capacidad_personas) facts.push(['area', area(p.sup_cubierta_m2)]);
    if (!esLote && p.dormitorios) facts.push(['bed', p.dormitorios + ' dorm.']);
    if (!esLote && p.banos) facts.push(['bath', plural(p.banos, 'baño', 'baños')]);

    return el('article', { class: 'card demo-card' + (['vendida', 'alquilada'].includes(p.estado) ? ' card--sold' : '') },
      el('a', { class: 'card__link', href: fichaUrl(p) },
        el('div', { class: 'card__media' }, media,
          el('div', { class: 'card__badges' },
            el('span', { class: 'badge badge--demo', text: 'Cargada en la demo' }),
            p.operacion === 'alquiler' && p.modalidad_alquiler ? el('span', { class: 'badge badge--light', text: 'Alquiler ' + C.modalidades[p.modalidad_alquiler].toLowerCase() }) : null,
            badge ? el('span', { class: 'badge ' + (p.estado === 'reservada' ? 'badge--warning' : 'badge--dark'), text: badge }) : null)),
        el('div', { class: 'card__body' },
          el('p', { class: 'card__type', text: tipo(p.tipo) + ' · Dueño directo' }),
          el('p', { class: 'card__price', text: precio(p) }),
          el('h3', { class: 'card__title', text: p.titulo }),
          el('ul', { class: 'card__facts' }, facts.map(([ic, t]) => el('li', {}, icon(ic), el('span', { text: t })))))));
  };

  // ---------------------------------------------------------------- catálogo
  const initCatalog = () => {
    const mias = load().props.filter((p) => PUBLICOS.includes(p.estado) && seccion(p) === PAGE);
    if (mias.length === 0) return;
    let grid = document.querySelector('#propiedades .card-grid');
    if (!grid) {
      const empty = document.querySelector('#propiedades .empty-state');
      grid = el('ul', { class: 'card-grid' });
      if (empty) empty.replaceWith(grid); else document.querySelector('#propiedades .container')?.append(grid);
    }
    mias.slice().reverse().forEach((p) => grid.prepend(el('li', {}, card(p))));
  };

  // ---------------------------------------------------------------- cargar
  const resize = (file) => new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const max = 800;
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * k);
      canvas.height = Math.round(img.height * k);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.72)); // re-encodear descarta EXIF/GPS, como el sitio real
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('imagen inválida')); };
    img.src = url;
  });

  const initCargar = () => {
    const form = document.querySelector('.property-form');
    if (!form) return;
    const MAX = 6;
    const fotos = [];
    const grid = form.querySelector('.photo-grid');
    const meta = form.querySelector('#h-fotos .form-card__meta');

    const msg = el('div', { class: 'notice demo-msg', role: 'alert', hidden: true });
    form.querySelector('.form-actions')?.before(msg);
    const show = (text, ok = false) => {
      msg.hidden = false;
      msg.className = 'notice demo-msg ' + (ok ? 'demo-msg--ok' : 'demo-msg--error');
      msg.textContent = text;
      msg.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };

    const renderFotos = () => {
      if (meta) meta.textContent = fotos.length + ' de ' + MAX + ' (demo)';
      if (!grid) return;
      grid.replaceChildren(...fotos.map((src, i) => el('li', { class: 'photo' },
        el('img', { class: 'photo__img demo-photo', src, alt: 'Foto ' + (i + 1) }),
        i === 0 ? el('span', { class: 'photo__badge', text: 'Portada' }) : null,
        el('div', { class: 'photo__actions' },
          i > 0 ? el('button', { type: 'button', class: 'photo__btn', 'aria-label': 'Usar como portada', onclick: () => { fotos.unshift(...fotos.splice(i, 1)); renderFotos(); } }, icon('arrow-right', 'icon icon--flip')) : null,
          el('button', { type: 'button', class: 'photo__btn photo__btn--danger', 'aria-label': 'Quitar foto ' + (i + 1), onclick: () => { fotos.splice(i, 1); renderFotos(); } }, icon('trash'))))));
    };

    form.querySelectorAll('input[type=file]').forEach((input) => input.addEventListener('change', async () => {
      for (const f of input.files) {
        if (fotos.length >= MAX) { show('En la demo se pueden cargar hasta ' + MAX + ' fotos (en el sitio real, 15 + plano).'); break; }
        if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { show('«' + f.name + '» no es JPG, PNG ni WEBP.'); continue; }
        try { fotos.push(await resize(f)); } catch (e) { show('No se pudo leer «' + f.name + '».'); }
      }
      input.value = '';
      renderFotos();
    }));

    // Solo cuentan los campos visibles (igual que el servidor descartará los que no aplican).
    const visible = (e) => (typeof e.checkVisibility === 'function' ? e.checkVisibility() : true);
    const val = (name) => {
      const e = [...form.elements].find((x) => x.name === name && visible(x) && (!['radio', 'checkbox'].includes(x.type) || x.checked));
      return e ? e.value.trim() : '';
    };
    const checked = (name) => [...form.elements].some((x) => x.name === name && x.checked && visible(x));

    const collect = () => {
      const op = val('operacion') || 'venta';
      const mod = op === 'alquiler' ? (val('modalidad_alquiler') || 'temporario') : null;
      return {
        titulo: val('titulo'),
        tipo: val('tipo') || 'otro',
        operacion: op,
        modalidad_alquiler: mod,
        precio: num(val('precio')),
        moneda: val('moneda') || 'USD',
        precio_a_consultar: checked('precio_a_consultar'),
        precio_periodo: op === 'alquiler' ? (mod === 'anual' ? 'mes' : (val('precio_periodo') || 'noche')) : null,
        expensas: num(val('expensas')),
        expensas_moneda: val('expensas_moneda') || 'ARS',
        ubicacion_referencia: val('ubicacion_referencia'),
        sup_lote_m2: num(val('sup_lote_m2')),
        frente_m: num(val('frente_m')),
        fondo_m: num(val('fondo_m')),
        sup_cubierta_m2: num(val('sup_cubierta_m2')),
        sup_semicubierta_m2: num(val('sup_semicubierta_m2')),
        ambientes: num(val('ambientes')),
        dormitorios: num(val('dormitorios')),
        banos: num(val('banos')),
        cocheras: num(val('cocheras')),
        antiguedad_anios: num(val('antiguedad_anios')),
        a_estrenar: checked('a_estrenar'),
        orientacion: val('orientacion'),
        capacidad_personas: num(val('capacidad_personas')),
        estadia_minima_noches: num(val('estadia_minima_noches')),
        disponibilidad: val('disponibilidad'),
        amenities: [...form.elements].filter((x) => x.name === 'amenities[]' && x.checked && visible(x)).map((x) => x.value),
        descripcion: (form.querySelector('[name=descripcion]')?.value || '').trim(),
        video_url: val('video_url'),
        whatsapp_contacto: val('whatsapp_contacto'),
        email_contacto: val('email_contacto'),
      };
    };

    const submit = (accion) => {
      const p = collect();
      if (p.titulo === '') return show('Falta el título del aviso.');
      if (p.tipo === 'lote' && p.operacion === 'alquiler') return show('Los lotes solo se publican en venta. Elegí otro tipo o cambiá a “Vender”.');
      if (p.precio === null && !p.precio_a_consultar) return show('Falta el precio (o marcá “Prefiero no publicar el precio”).');
      if (accion === 'revision' && fotos.length === 0
        && !window.confirm('No agregaste fotos. En el sitio real se pide al menos 1 para enviar a revisión. ¿Enviar igual (demo)?')) return;

      const db = load();
      const prop = Object.assign(p, {
        id: db.nextId,
        fotos: fotos.slice(),
        estado: accion === 'revision' ? 'pendiente' : 'borrador',
        motivo_rechazo: null,
        creada_at: new Date().toISOString(),
        publicada_at: null,
      });
      db.nextId += 1;
      db.props.push(prop);
      if (!save(db)) return;
      window.location.href = ROOT + 'admin/?' + (accion === 'revision' ? 'enviada=' : 'borrador=') + prop.id;
    };

    form.addEventListener('submit', (e) => e.preventDefault());
    form.querySelectorAll('button[name=accion]').forEach((b) => b.addEventListener('click', () => submit(b.value)));
    const nota = form.closest('.panel-page')?.querySelector('.notice--demo');
    if (nota) nota.append(el('span', { class: 'demo-hint', text: ' En esta vista previa los botones sí guardan (en este navegador). Podés reemplazar las fotos de ejemplo con las tuyas.' }));
  };

  // ---------------------------------------------------------------- admin
  const initAdmin = () => {
    const root = document.getElementById('demo-root');
    if (!root) return;
    const qs = new URLSearchParams(location.search);
    let filtro = 'pendiente';

    const login = () => {
      const err = el('p', { class: 'demo-login__error', role: 'alert', hidden: true, text: 'Usuario o contraseña incorrectos.' });
      const user = el('input', { class: 'field__control', id: 'd-user', name: 'user', autocomplete: 'username', required: true });
      const pass = el('input', { class: 'field__control', id: 'd-pass', name: 'pass', type: 'password', autocomplete: 'current-password', required: true });
      root.replaceChildren(
        el('section', { class: 'demo-login' },
          el('h1', { class: 'panel-page__title', text: 'Panel de administración' }),
          aviso(),
          el('p', { class: 'notice notice--demo' }, icon('info'),
            el('span', {}, 'Login ', el('strong', { text: 'simulado' }), ' de la vista previa: usuario ', el('code', { text: 'admin' }), ', contraseña ', el('code', { text: 'admin' }),
              '. En el sitio real el administrador entra con su cuenta de Google.')),
          el('form', { class: 'demo-login__form', onsubmit: (e) => {
            e.preventDefault();
            if (user.value.trim() === 'admin' && pass.value === 'admin') { sessionStorage.setItem(AKEY, '1'); panel(); } else { err.hidden = false; }
          } },
          el('div', { class: 'field' }, el('label', { class: 'field__label', for: 'd-user', text: 'Usuario' }), user),
          el('div', { class: 'field' }, el('label', { class: 'field__label', for: 'd-pass', text: 'Contraseña' }), pass),
          err,
          el('button', { class: 'btn btn--primary btn--block', type: 'submit', text: 'Entrar' }))));
    };

    const aviso = () => {
      if (qs.get('enviada')) return el('p', { class: 'notice demo-msg demo-msg--ok', role: 'status', text: '¡Listo! Tu publicación se envió a revisión. Entrá como admin para aprobarla.' });
      if (qs.get('borrador')) return el('p', { class: 'notice demo-msg demo-msg--ok', role: 'status', text: 'Borrador guardado. Desde el panel admin podés verlo o enviarlo a revisión.' });
      return null;
    };

    const update = (id, cambios) => {
      const db = load();
      const p = db.props.find((x) => x.id === id);
      if (!p) return;
      Object.assign(p, cambios);
      save(db);
      panel();
    };

    const acciones = (p) => {
      const b = (text, cls, fn) => el('button', { type: 'button', class: 'btn btn--sm ' + cls, onclick: fn, text });
      const out = [el('a', { class: 'btn btn--sm btn--outline', href: fichaUrl(p), text: 'Ver ficha' })];
      if (['pendiente', 'borrador', 'rechazada', 'pausada'].includes(p.estado)) {
        out.push(b(p.estado === 'pausada' ? 'Reactivar' : 'Aprobar', 'btn--primary', () => update(p.id, { estado: 'activa', motivo_rechazo: null, publicada_at: p.publicada_at || new Date().toISOString() })));
      }
      if (['pendiente', 'borrador'].includes(p.estado)) {
        out.push(b('Rechazar', 'btn--outline', () => {
          const motivo = window.prompt('Motivo del rechazo (lo vería el anunciante):', 'Faltan fotos o datos.');
          if (motivo !== null) update(p.id, { estado: 'rechazada', motivo_rechazo: motivo.trim().slice(0, 500) });
        }));
      }
      if (['activa', 'reservada'].includes(p.estado)) {
        if (p.estado === 'activa') out.push(b('Reservada', 'btn--outline', () => update(p.id, { estado: 'reservada' })));
        out.push(b(p.operacion === 'alquiler' ? 'Alquilada' : 'Vendida', 'btn--outline', () => update(p.id, { estado: p.operacion === 'alquiler' ? 'alquilada' : 'vendida' })));
        out.push(b('Pausar', 'btn--outline', () => update(p.id, { estado: 'pausada' })));
      }
      out.push(b('Eliminar', 'btn--outline demo-danger', () => {
        if (!window.confirm('¿Eliminar «' + p.titulo + '»?')) return;
        const db = load();
        db.props = db.props.filter((x) => x.id !== p.id);
        save(db);
        panel();
      }));
      return out;
    };

    const grupos = {
      pendiente: ['Pendientes', (p) => p.estado === 'pendiente'],
      publicadas: ['Publicadas', (p) => PUBLICOS.includes(p.estado)],
      otras: ['Borradores, rechazadas y pausadas', (p) => ['borrador', 'rechazada', 'pausada'].includes(p.estado)],
      todas: ['Todas', () => true],
    };

    const panel = () => {
      const props = load().props;
      const lista = props.filter(grupos[filtro][1]).slice().reverse();
      root.replaceChildren(
        el('header', { class: 'demo-admin__header' },
          el('div', {},
            el('p', { class: 'eyebrow', text: 'Vista previa' }),
            el('h1', { class: 'panel-page__title', text: 'Panel de administración' })),
          el('div', { class: 'demo-admin__tools' },
            el('a', { class: 'btn btn--sm btn--primary', href: ROOT + 'cargar/venta/', text: 'Cargar propiedad' }),
            el('button', { type: 'button', class: 'btn btn--sm btn--outline', text: 'Cerrar sesión', onclick: () => { sessionStorage.removeItem(AKEY); login(); } }),
            el('button', { type: 'button', class: 'btn btn--sm btn--outline demo-danger', text: 'Borrar datos de la demo', onclick: () => {
              if (window.confirm('¿Borrar todas las publicaciones cargadas en este navegador?')) { localStorage.removeItem(KEY); panel(); }
            } }))),
        aviso(),
        el('p', { class: 'demo-admin__lead', text: 'Revisá lo que cargan los anunciantes. Lo que aprobás aparece en su sección del catálogo (Comprar, Lotes o Alquilar). En el sitio real cada acción queda registrada en la auditoría y se avisa por email.' }),
        el('nav', { class: 'demo-filter', 'aria-label': 'Filtrar publicaciones' },
          Object.entries(grupos).map(([k, [label, fn]]) => el('button', {
            type: 'button', class: 'demo-filter__btn' + (k === filtro ? ' is-active' : ''), 'aria-pressed': k === filtro ? 'true' : 'false',
            onclick: () => { filtro = k; panel(); },
          }, label + ' ', el('span', { class: 'demo-filter__count', text: String(props.filter(fn).length) })))),
        lista.length === 0
          ? el('div', { class: 'empty-state' }, icon('home', 'icon icon--xl'),
            el('h2', { class: 'empty-state__title', text: props.length === 0 ? 'Todavía no se cargó nada' : 'No hay publicaciones en este grupo' }),
            el('p', { text: 'Cargá una casa, un lote o un alquiler y enviala a revisión para verla acá.' }),
            el('a', { class: 'btn btn--outline', href: ROOT + 'cargar/venta/', text: 'Cargar propiedad' }))
          : el('ul', { class: 'demo-list' }, lista.map((p) => el('li', { class: 'demo-item' },
            p.fotos && p.fotos[0]
              ? el('img', { class: 'demo-item__img', src: p.fotos[0], alt: '' })
              : el('div', { class: 'demo-item__img card__placeholder card__placeholder--' + (p.tipo === 'lote' ? 'lote' : 'lago') }, icon(p.tipo === 'lote' ? 'lot' : 'home', 'icon icon--lg')),
            el('div', { class: 'demo-item__body' },
              el('p', { class: 'card__type', text: tipo(p.tipo) + ' ' + operacion(p) + ' · #' + p.id }),
              el('h2', { class: 'demo-item__title', text: p.titulo }),
              el('p', { class: 'demo-item__price', text: precio(p) }),
              el('p', { class: 'demo-item__meta' },
                el('span', { class: 'demo-pill demo-pill--' + p.estado, text: ESTADOS[p.estado] || p.estado }),
                ' Cargada el ' + fecha(p.creada_at) + (p.publicada_at ? ' · publicada el ' + fecha(p.publicada_at) : '')),
              p.motivo_rechazo ? el('p', { class: 'demo-item__motivo', text: 'Motivo del rechazo: ' + p.motivo_rechazo }) : null,
              el('div', { class: 'demo-item__actions' }, acciones(p)))))));
    };

    if (isAdmin()) panel(); else login();
  };

  // ---------------------------------------------------------------- ficha (espejo de public/property.php)
  const initPropiedad = () => {
    const root = document.getElementById('demo-root');
    if (!root) return;
    const id = Number(new URLSearchParams(location.search).get('id'));
    const p = load().props.find((x) => x.id === id);
    const visible = p && (PUBLICOS.includes(p.estado) || isAdmin());
    if (!visible) {
      root.replaceChildren(el('section', { class: 'error-page' }, el('div', { class: 'container error-page__inner' },
        el('p', { class: 'error-page__code', 'aria-hidden': 'true', text: '404' }),
        el('h1', { class: 'error-page__title', text: 'No encontramos esta propiedad' }),
        el('p', { class: 'error-page__text', text: 'Puede que todavía no esté aprobada, que la hayan pausado o que se haya cargado en otro navegador (en la vista previa los datos quedan en el navegador de quien los carga).' }),
        el('div', { class: 'error-page__actions' }, el('a', { class: 'btn btn--primary', href: ROOT, text: 'Ver propiedades' }), el('a', { class: 'btn btn--outline', href: ROOT + 'admin/', text: 'Panel admin' })))));
      return;
    }
    document.title = p.titulo + ' · Propiedades Puerto del Águila (vista previa)';
    document.body.classList.add('has-contact-bar');
    const esLote = p.tipo === 'lote';
    const esTemp = p.operacion === 'alquiler' && p.modalidad_alquiler === 'temporario';
    const sec = C.secciones[seccion(p)];
    const expensas = p.expensas ? money(p.expensas, p.expensas_moneda) + ' / mes' : '';
    const badge = badgeEstado(p.estado);
    const digits = (p.whatsapp_contacto || '').replace(/\D/g, '');
    const wa = digits ? 'https://wa.me/' + (digits.length === 10 ? '549' + digits : digits) + '?text='
      + encodeURIComponent('Hola, vi tu ' + (esLote ? 'lote' : p.operacion === 'alquiler' ? 'alquiler' : 'propiedad') + ' “' + p.titulo + '” en Puerto del Águila: ' + location.href) : '#';

    const datos = (esLote
      ? [['lot', area(p.sup_lote_m2), 'de terreno'], ['ruler', medidas(p.frente_m, p.fondo_m), 'frente × fondo']]
      : esTemp
        ? [['users', plural(p.capacidad_personas, 'persona', 'personas'), ''], ['bed', plural(p.dormitorios, 'dormitorio', 'dormitorios'), ''],
          ['bath', plural(p.banos, 'baño', 'baños'), ''], ['calendar', plural(p.estadia_minima_noches, 'noche', 'noches'), 'mínimo']]
        : [['lot', area(p.sup_lote_m2), 'terreno'], ['area', area(p.sup_cubierta_m2), 'cubiertos'], ['bed', plural(p.dormitorios, 'dormitorio', 'dormitorios'), ''],
          ['bath', plural(p.banos, 'baño', 'baños'), ''], ['car', plural(p.cocheras, 'cochera', 'cocheras'), '']]
    ).filter((d) => d[1]);

    const op = p.operacion === 'alquiler' ? 'Alquiler' + (C.modalidades[p.modalidad_alquiler] ? ' ' + C.modalidades[p.modalidad_alquiler].toLowerCase() : '') : 'Venta';
    const ficha = (esLote
      ? [['Tipo', tipo(p.tipo)], ['Operación', op], ['Superficie', area(p.sup_lote_m2)], ['Medidas (frente × fondo)', medidas(p.frente_m, p.fondo_m)],
        ['Orientación', p.orientacion], ['Expensas', expensas], ['Ubicación en el barrio', p.ubicacion_referencia]]
      : [['Tipo', tipo(p.tipo)], ['Operación', op], ['Capacidad', plural(p.capacidad_personas, 'persona', 'personas')],
        ['Estadía mínima', plural(p.estadia_minima_noches, 'noche', 'noches')], ['Disponibilidad', p.disponibilidad],
        ['Superficie del lote', area(p.sup_lote_m2)], ['Superficie cubierta', area(p.sup_cubierta_m2)], ['Superficie semicubierta', area(p.sup_semicubierta_m2)],
        ['Ambientes', p.ambientes], ['Dormitorios', p.dormitorios], ['Baños', p.banos], ['Cocheras', p.cocheras],
        ['Antigüedad', p.operacion === 'alquiler' ? '' : p.a_estrenar ? 'A estrenar' : plural(p.antiguedad_anios, 'año', 'años')],
        ['Orientación', p.orientacion], ['Expensas', expensas], ['Ubicación en el barrio', p.ubicacion_referencia]]
    ).filter(([, v]) => v !== null && v !== undefined && v !== '' && v !== 0)
      .map(([k, v]) => [k, k === 'Orientación' ? String(v).charAt(0).toUpperCase() + String(v).slice(1) : String(v)]);

    const amen = (p.amenities || []).filter((a) => C.amenities[a]);
    const fotos = p.fotos || [];
    const precioTxt = precio(p);

    root.replaceChildren(el('article', { class: 'property', 'aria-labelledby': 'prop-title' },
      !PUBLICOS.includes(p.estado) ? el('div', { class: 'container' }, el('p', { class: 'notice notice--demo property__demo', role: 'note' }, icon('info'),
        el('span', {}, 'Vista del admin: esta publicación está ', el('strong', { text: (ESTADOS[p.estado] || p.estado).toLowerCase() }), ' y no se ve en el catálogo.'))) : null,
      el('nav', { class: 'container breadcrumb', 'aria-label': 'Ruta de navegación' }, el('ol', {},
        el('li', {}, el('a', { href: ROOT, text: 'Propiedades' })),
        el('li', {}, el('a', { href: ROOT + sec.path.replace(/^\//, '') + (sec.path === '/' ? '' : '/'), text: sec.titulo })),
        el('li', { 'aria-current': 'page', text: p.titulo }))),
      el('section', { class: 'gallery container', 'aria-label': 'Fotos de la propiedad' },
        el('ul', { class: 'gallery__track' }, (fotos.length ? fotos.slice(0, 5) : [null]).map((src, i) => el('li', { class: 'gallery__item' + (i === 0 ? ' gallery__item--main' : '') },
          src ? el('img', { class: 'demo-gallery-img', src, alt: 'Foto ' + (i + 1) + ' de ' + fotos.length + ': ' + p.titulo })
            : el('div', { class: 'card__placeholder card__placeholder--' + (esLote ? 'lote' : 'lago'), role: 'img', 'aria-label': 'Sin fotos' }, icon(esLote ? 'lot' : 'home', 'icon icon--xl'))))),
        fotos.length ? el('span', { class: 'gallery__count' }, icon('camera'), ' ' + fotos.length + (fotos.length === 1 ? ' foto' : ' fotos')) : null),
      el('div', { class: 'container property__layout' },
        el('div', { class: 'property__main' },
          el('header', { class: 'property__header' },
            el('p', { class: 'eyebrow', text: tipo(p.tipo) + ' ' + operacion(p) + ' · Puerto del Águila' }),
            el('h1', { id: 'prop-title', class: 'property__title', text: p.titulo }),
            p.ubicacion_referencia ? el('p', { class: 'property__location' }, icon('pin'), ' ' + p.ubicacion_referencia) : null,
            badge ? el('span', { class: 'badge ' + (p.estado === 'reservada' ? 'badge--warning' : 'badge--dark'), text: badge }) : null),
          el('div', { class: 'property__price-mobile' },
            el('p', { class: 'property__price', text: precioTxt }),
            expensas ? el('p', { class: 'property__expensas', text: 'Expensas ' + expensas }) : null),
          datos.length ? el('ul', { class: 'facts', 'aria-label': 'Datos principales' }, datos.map(([ic, v, suf]) => el('li', { class: 'facts__item' }, icon(ic),
            el('span', {}, el('strong', { text: v }), suf ? ' ' + suf : '')))) : null,
          p.descripcion ? el('section', { class: 'property__section' },
            el('h2', { class: 'property__h2', text: 'Descripción' }),
            el('div', { class: 'property__desc demo-desc', text: p.descripcion })) : null,
          el('section', { class: 'property__section' },
            el('h2', { class: 'property__h2', text: 'Ficha técnica' }),
            el('dl', { class: 'spec' }, ficha.map(([k, v]) => el('div', { class: 'spec__row' }, el('dt', { text: k }), el('dd', { text: v }))))),
          amen.length ? el('section', { class: 'property__section' },
            el('h2', { class: 'property__h2', text: esLote ? 'Servicios del lote' : 'Características y servicios' }),
            el('ul', { class: 'amenities' }, amen.map((a) => el('li', {}, icon('check'), ' ' + C.amenities[a][0])))) : null,
          /^https:\/\/(www\.)?(youtube\.com|youtu\.be)\//.test(p.video_url || '') ? el('section', { class: 'property__section' },
            el('h2', { class: 'property__h2', text: 'Video' }),
            el('a', { class: 'link-arrow', href: p.video_url, rel: 'noopener', target: '_blank' }, 'Ver video en YouTube ', icon('arrow-right'))) : null),
        el('aside', { class: 'property__aside', 'aria-label': 'Precio y contacto' },
          el('div', { class: 'contact-card' },
            el('p', { class: 'contact-card__label', text: precioLabel(p) }),
            el('p', { class: 'property__price', text: precioTxt }),
            expensas ? el('p', { class: 'property__expensas', text: 'Expensas ' + expensas }) : null,
            el('a', { class: 'btn btn--whatsapp btn--block', href: wa, rel: 'noopener', target: '_blank' }, icon('whatsapp'), ' Consultar por WhatsApp'),
            el('div', { class: 'advertiser' },
              el('span', { class: 'advertiser__avatar', 'aria-hidden': 'true', text: 'D' }),
              el('div', {}, el('p', { class: 'advertiser__type', text: 'Dueño directo' }), el('p', { class: 'advertiser__name', text: 'Anunciante de la demo' }))),
            el('p', { class: 'verified' }, icon('shield'), ' Publicación revisada por la administración de Puerto del Águila'),
            p.publicada_at ? el('p', { class: 'contact-card__date', text: 'Publicada el ' + fecha(p.publicada_at) }) : null))),
      el('div', { class: 'contact-bar' },
        el('div', { class: 'contact-bar__price' }, el('span', { class: 'contact-bar__amount', text: precioTxt })),
        el('a', { class: 'btn btn--whatsapp', href: wa, rel: 'noopener', target: '_blank' }, icon('whatsapp'), ' WhatsApp'))));
  };

  // ---------------------------------------------------------------- arranque
  const start = () => {
    if (!C) return;
    if (['comprar', 'lotes', 'alquilar'].includes(PAGE)) initCatalog();
    if (PAGE === 'cargar') initCargar();
    if (PAGE === 'admin') initAdmin();
    if (PAGE === 'propiedad') initPropiedad();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

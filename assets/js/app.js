/*
 * Propiedades Puerto del Águila — componentes Alpine.js (build CSP).
 *
 * Con @alpinejs/csp las expresiones de los atributos x-* solo pueden referenciar
 * propiedades/métodos registrados acá (no se evalúa JS arbitrario → CSP sin 'unsafe-eval').
 * Este archivo se carga con `defer` ANTES de Alpine.
 */
document.documentElement.classList.add('js');

document.addEventListener('alpine:init', () => {
  // Menú principal (mobile drawer)
  window.Alpine.data('nav', () => ({
    open: false,
    get expanded() { return this.open ? 'true' : 'false'; },
    get navClass() { return this.open ? 'is-open' : ''; },
    toggle() {
      this.open = !this.open;
      document.body.classList.toggle('nav-open', this.open);
    },
    close() {
      this.open = false;
      document.body.classList.remove('nav-open');
    },
  }));
});

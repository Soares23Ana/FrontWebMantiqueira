import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// Limpa a tela simulada entre um teste e outro.
afterEach(() => {
  cleanup();
});

// O jsdom não tem IntersectionObserver (usado pelo Reveal da loja): uma versão que não observa nada.
if (!('IntersectionObserver' in globalThis)) {
  class SemObservar {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() { return []; }
  }
  Object.assign(globalThis, { IntersectionObserver: SemObservar });
}

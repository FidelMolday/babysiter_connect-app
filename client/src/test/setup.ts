import "@testing-library/jest-dom/vitest";

window.matchMedia =
  window.matchMedia ||
  vi.fn().mockImplementation(query => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));

window.IntersectionObserver =
  window.IntersectionObserver ||
  vi.fn(() => ({
    observe: vi.fn(),
    unobserve: vi.fn(),
    disconnect: vi.fn(),
  }));

window.ResizeObserver =
  window.ResizeObserver ||
  vi.fn(() => ({
    observe: vi.fn(),
    unobserve: vi.fn(),
    disconnect: vi.fn(),
  }));

window.scrollTo = window.scrollTo || vi.fn();

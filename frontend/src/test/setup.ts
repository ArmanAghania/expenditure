import "@testing-library/jest-dom/vitest";

// MUI components sometimes probe matchMedia under jsdom (e.g. useMediaQuery) --
// jsdom does not implement it natively, so polyfill a minimal stub.
if (!window.matchMedia) {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList;
}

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

// @mui/x-charts (Phase-10 Trend LineChart) sizes its drawing area from a
// ResizeObserver, which jsdom does not implement. A no-size observer leaves the
// chart at 0x0 so no series/axis/reference-line elements render. Stub one that
// reports a fixed non-zero box on observe() so the SVG (line paths, axes, and the
// y=0 / boundary ChartsReferenceLines) actually renders under test.
if (!("ResizeObserver" in globalThis)) {
  class ResizeObserverStub {
    private callback: ResizeObserverCallback;
    constructor(callback: ResizeObserverCallback) {
      this.callback = callback;
    }
    observe(target: Element) {
      const contentRect = {
        width: 600,
        height: 300,
        top: 0,
        left: 0,
        right: 600,
        bottom: 300,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      } as DOMRectReadOnly;
      this.callback(
        [{ target, contentRect } as unknown as ResizeObserverEntry],
        this as unknown as ResizeObserver,
      );
    }
    unobserve() {}
    disconnect() {}
  }
  globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;
}

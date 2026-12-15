// This template contains only static controls. Page metadata is assigned through the DOM.
let nextGraph = 0;

export function createOrbitFrame(host) {
  const id = 'pg-orbit-' + ++nextGraph;
  const wrapper = document.createElement('div');
  wrapper.className = 'pg-orbit';
  wrapper.innerHTML = `
<div class="pg-graph-frame">
    <div class="pg-controls">
      <div class="pg-search" role="search" aria-label="Graph">
        <button type="button" class="pg-search-toggle" aria-label="Search graph" title="Search graph" aria-expanded="false">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/></svg>
        </button>
        <input type="search" aria-label="Search graph nodes" placeholder="Search graph" disabled>
        <span class="pg-search-status" role="status"></span>
      </div>
      <div class="pg-tools" role="group" aria-label="Graph controls">
        <button type="button" class="pg-mode" data-mode="orbit" aria-label="Switch to pan" title="Orbit active · Switch to pan">
          <svg class="pg-orbit-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="6.5"/><ellipse cx="12" cy="12" rx="11" ry="3.8" transform="rotate(-35 12 12)"/></svg>
          <svg class="pg-pan-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 13.5v-7a1.5 1.5 0 0 1 3 0v-2a1.5 1.5 0 0 1 3 0V6a1.5 1.5 0 0 1 3 0v2.5a1.5 1.5 0 0 1 3 0v5.8c0 4.4-2.2 7-6.6 7-2.7 0-4.3-1-6-3.1L3.7 13a1.5 1.5 0 0 1 2.4-1.8ZM11 6.5v4.3M14 6v4.8M17 8.5V12"/></svg>
        </button>
        <div class="pg-zoom">
          <button type="button" class="pg-out" aria-label="Zoom out" title="Zoom out (−)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg>
          </button>
          <output class="pg-level" aria-label="Zoom" aria-live="off">100%</output>
          <button type="button" class="pg-in" aria-label="Zoom in" title="Zoom in (+)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M12 5v14"/></svg>
          </button>
        </div>
        <button type="button" class="pg-reset" aria-label="Reset view" title="Reset view to 100% (0)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/></svg>
        </button>
      </div>
    </div>
      <section class="pg-scene" tabindex="0" aria-label="Interactive link graph">
        <svg class="pg-edges" aria-hidden="true">
          <defs>
            <mask id="${id}-gaps" maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
              <rect width="100%" height="100%" fill="white"/>
              <path fill="black"/>
            </mask>
          </defs>
          <g mask="url(#${id}-gaps)"></g>
        </svg>
        <div class="pg-nodes"></div>
      </section>
    </div>
    <p class="pg-help" hidden>Drag to <span class="pg-drag-action">orbit</span>. <span class="pg-pointer-help"><span class="pg-pan-hint">Shift-drag to pan. </span>Scroll to zoom.</span><span class="pg-touch-help">Use two fingers to pan and zoom.</span> Select a title to read.</p>
    <p class="pg-keys" hidden>Arrow keys follow the selected drag mode. Shift and arrow keys pan. Plus and minus zoom. Zero resets the view.</p>
`;
  wrapper.querySelector('.pg-search input').id = id + '-search';
  wrapper.querySelector('.pg-search-toggle').setAttribute('aria-controls', id + '-search');
  wrapper.querySelector('.pg-help').id = id + '-help';
  wrapper.querySelector('.pg-keys').id = id + '-keys';
  wrapper.querySelector('.pg-scene').setAttribute('aria-describedby', id + '-help ' + id + '-keys');
  host.append(wrapper);
  return wrapper;
}

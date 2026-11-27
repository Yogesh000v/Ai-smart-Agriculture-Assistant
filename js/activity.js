/**
 * ============================================================================
 * AgriAPI  - one place for authenticated calls to the backend.
 * Activity - reports what a signed-in farmer / buyer is doing to the server.
 * Load AFTER auth.js and BEFORE the feature modules (see index.html).
 * ============================================================================
 */
const AgriAPI = {
  /** Backend session token, or null for guests / offline (local-only) sessions. */
  token() {
    const t = window.Auth && Auth.token;
    return (t && !/^(local|simulated)/.test(String(t))) ? String(t) : null;
  },

  /** Never throws. Returns { reachable, ok, status, data }. */
  async call(method, path, body, timeoutMs) {
    const base = window.App ? App.apiBase : '';
    const headers = {};
    const t = this.token();
    if (t) headers['Authorization'] = 'Bearer ' + t;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    try {
      const res = await fetch(base + path, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: window.timeoutSignal ? window.timeoutSignal(timeoutMs || 20000) : undefined
      });
      let data = null;
      try { data = await res.json(); } catch (e) { /* empty body */ }
      return { reachable: true, ok: res.ok, status: res.status, data };
    } catch (e) {
      return { reachable: false, ok: false, status: 0, data: null };
    }
  }
};

const Activity = {
  TAB_NAMES: {
    'tab-telemetry': 'Farm IoT Cockpit',
    'tab-crop': 'AI Crop Recommender',
    'tab-disease': 'AI Disease Diagnostic Lab',
    'tab-irrigation': 'Smart Irrigation & Weather',
    'tab-market': 'Marketplace',
    'tab-orders': 'My Orders'
  },
  _lastTab: '',
  _lastTabAt: 0,
  _cropUserAction: false,

  /** Fire-and-forget. Does nothing for guests or offline sessions. */
  track(action, details = '') {
    try {
      if (!AgriAPI.token()) return;
      AgriAPI.call('POST', '/api/activity', { action, details: String(details).slice(0, 300) }, 10000);
    } catch (e) { /* never break the app for logging */ }
  },

  init() {
    // 1) Which section the user opens
    if (window.App && typeof App.switchTab === 'function') {
      const origSwitch = App.switchTab.bind(App);
      App.switchTab = (id) => {
        origSwitch(id);
        const name = this.TAB_NAMES[id];
        if (name && (id !== this._lastTab || Date.now() - this._lastTabAt > 5000)) {
          this._lastTab = id;
          this._lastTabAt = Date.now();
          this.track('tab_view', name);
        }
      };
    }

    // 2) Manual irrigation valve use (not the automatic AI trigger)
    if (window.IrrigationCtrl && typeof IrrigationCtrl.setValveState === 'function') {
      const origValve = IrrigationCtrl.setValveState.bind(IrrigationCtrl);
      IrrigationCtrl.setValveState = (id, state, reason = 'MANUAL') => {
        origValve(id, state, reason);
        if (/^MANUAL/.test(reason)) {
          const v = IrrigationCtrl.valves[id];
          this.track('valve', `${v ? v.name : 'Zone ' + id} -> ${state ? 'ON' : 'OFF'}`);
        }
      };
    }

    // 3) Crop recommender - only when the user asks for it (not the automatic first run)
    if (window.AICropEngine && typeof AICropEngine.renderResult === 'function') {
      const origRender = AICropEngine.renderResult.bind(AICropEngine);
      AICropEngine.renderResult = (data) => {
        origRender(data);
        if (this._cropUserAction && data && data.recommended_crop) {
          this._cropUserAction = false;
          this.track('crop_recommend', `${data.recommended_crop} (${data.confidence}% match)`);
        }
      };
      const flag = () => { this._cropUserAction = true; };
      const runBtn = document.getElementById('runCropModelBtn');
      if (runBtn) runBtn.addEventListener('click', flag);
      document.querySelectorAll('.preset-chip').forEach(c => c.addEventListener('click', flag));
    }
  }
};

window.AgriAPI = AgriAPI;
window.Activity = Activity;
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => Activity.init());
} else {
  Activity.init();
}

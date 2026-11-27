/**
- ============================================================================
- AI Smart Agriculture Assistant - Master Application Controller (JavaScript)
- Manages tabs, system state, connection detection, simulated fallback, and toasts.
- ============================================================================
 */

/**
- Backend URL for the deployed site. Fill this once after you deploy main.py
- (example: 'https://my-agri-api.onrender.com'). Leave '' for local use.
- You can also open the site once with  ?api=https://your-backend  and it is
- remembered on that device. Use  ?api=reset  to clear it.
 */
const DEPLOYED_API_BASE = 'https://ai-smart-agriculture-assistant-2.onrender.com';

function resolveApiBase() {
  const clean = u => String(u).trim().replace(/\/+$/, '');
  try {
    const q = new URLSearchParams(location.search).get('api');
    if (q === 'reset') localStorage.removeItem('agri_api_base');
    else if (q && /^https?:\/\//i.test(q)) localStorage.setItem('agri_api_base', clean(q));
  } catch (e) {}
  if (window.AGRI_API_BASE) return clean(window.AGRI_API_BASE);
  try {
    const saved = localStorage.getItem('agri_api_base');
    if (saved) return clean(saved);
  } catch (e) {}
  if (DEPLOYED_API_BASE) return clean(DEPLOYED_API_BASE);

  const h = location.hostname;
  // Opened from another device through the PC's LAN IP -> backend runs on that same PC.
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h) && h !== '127.0.0.1') return `${location.protocol}//${h}:8000`;
  return 'http://127.0.0.1:8000';
}

/** AbortSignal.timeout() is missing on older phone browsers - this works everywhere. */
function timeoutSignal(ms) {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return AbortSignal.timeout(ms);
  }
  if (typeof AbortController === 'undefined') return undefined;
  const ctrl = new AbortController();
  setTimeout(() => ctrl.abort(), ms);
  return ctrl.signal;
}
window.timeoutSignal = timeoutSignal;

const App = {
  apiBase: resolveApiBase(),
  nodeGatewayBase: 'http://127.0.0.1:5001',
  isBackendLive: false,
  isGatewayLive: false,
  activeTab: 'tab-telemetry',
  _lastSwitchId: '',
  _lastSwitchAt: 0,

  init() {
    this.initTabs();
    this.initTheme();
    this.checkConnections();

    // Restore last opened section across reloads (except logged-out orders tab)
    try {
      const savedTab = sessionStorage.getItem('agri_active_tab');
      const hasSession = !!(localStorage.getItem('agri_auth_user') && localStorage.getItem('agri_auth_token'));
      if (savedTab && (savedTab !== 'tab-orders' || hasSession) && document.getElementById(savedTab)) {
        this.switchTab(savedTab);
      }
    } catch (e) {}

    // Periodically verify connection every 6 seconds
    setInterval(() => this.checkConnections(), 6000);
    document.addEventListener('langchange', () => this.renderConnectionStatus());

    console.log("🌾 [AI Smart Agriculture Assistant] initialized successfully.");
  },

  initTabs() {
    const tabs = document.querySelectorAll('.nav-tab-btn');
    tabs.forEach(tab => {
      tab.addEventListener('click', () => {
        const targetId = tab.getAttribute('data-tab');
        this.switchTab(targetId);
      });
    });
  },

  switchTab(tabId) {
    if (!tabId) return;
    if (tabId === 'tab-orders') {
      const hasSession = window.Auth?.currentUser
        ? true
        : !!(localStorage.getItem('agri_auth_user') && localStorage.getItem('agri_auth_token'));
      if (!hasSession) tabId = 'tab-telemetry';
    }

    // Prevent double-blink from duplicate switchTab calls within 250ms
    const now = Date.now();
    if (this._lastSwitchId === tabId && (now - this._lastSwitchAt) < 250) {
      return;
    }
    this._lastSwitchId = tabId;
    this._lastSwitchAt = now;

    const targetPane = document.getElementById(tabId);
    const alreadyActive = this.activeTab === tabId && targetPane && targetPane.classList.contains('active');
    this.activeTab = tabId;

    try { sessionStorage.setItem('agri_active_tab', tabId); } catch (e) {}

    if (!alreadyActive) {
      // Update buttons
      document.querySelectorAll('.nav-tab-btn').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-tab') === tabId);
      });

      // Update panes
      document.querySelectorAll('.tab-pane').forEach(pane => {
        pane.classList.toggle('active', pane.id === tabId);
      });
    }

    // Trigger tab-specific redraws if needed (e.g. Chart.js resize)
    if (tabId === 'tab-telemetry' && window.IoTMonitor) {
      window.IoTMonitor.resizeChart();
    }
    if (tabId === 'tab-market' && window.Market) {
      if (typeof window.Market.clearCartNotif === 'function') window.Market.clearCartNotif();
      window.Market.render();
    }
    if (tabId === 'tab-orders' && window.Market) {
      window.Market.renderOrdersTab();
    }
    if (tabId === 'tab-irrigation') {
      if (window.IrrigationCtrl?.clearIrrigationNotif) window.IrrigationCtrl.clearIrrigationNotif();
      if (window.LiveWeather) window.LiveWeather.fetchWeather();
    }
  },

  initTheme() {
    const themeBtn = document.getElementById('themeToggleBtn');
    const savedTheme = localStorage.getItem('agri_theme') || 'dark';
    document.documentElement.setAttribute('data-theme', savedTheme);
    this.updateThemeIcon(savedTheme);

    if (themeBtn) {
      themeBtn.addEventListener('click', () => {
        const current = document.documentElement.getAttribute('data-theme');
        const next = current === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', next);
        localStorage.setItem('agri_theme', next);
        this.updateThemeIcon(next);
        if (window.IoTMonitor?.updateTheme) window.IoTMonitor.updateTheme(next);
      });
    }
  },

  updateThemeIcon(theme) {
    const btn = document.getElementById('themeToggleBtn');
    if (btn) {
      btn.innerHTML = theme === 'dark' ? '☀️' : '🌙';
    }
  },

  renderConnectionStatus() {
    const statusDot = document.getElementById('statusDot');
    const statusText = document.getElementById('statusText');
    const t = (k, fb) => (window.I18N ? I18N.t(k) : fb);
    if (this._connState === 'live') {
      if (statusDot) statusDot.className = 'status-dot';
      if (statusText) statusText.textContent = t('status_live', 'Live System | Connected');
    } else if (this._connState === 'gw') {
      if (statusDot) statusDot.className = 'status-dot';
      if (statusText) statusText.textContent = t('status_gw', '🟢 Node.js Gateway Live | Python Standby');
    } else if (this._connState === 'sim') {
      if (statusDot) statusDot.className = 'status-dot simulated';
      if (statusText) statusText.textContent = t('status_sim', '🟡 Standalone Simulation Mode (Ready)');
    }
  },

  async checkConnections() {
    try {
      const isLocalApi = /127\.0\.0\.1|localhost/.test(this.apiBase);
      const res = await fetch(`${this.apiBase}/api/status`, { signal: timeoutSignal(isLocalApi ? 1800 : 8000) });
      if (res.ok) {
        this.isBackendLive = true;
        this._connState = 'live';
        this.renderConnectionStatus();
        return;
      }
    } catch (e) {
      // Backend not running
    }

    try {
      const resNode = await fetch(`${this.nodeGatewayBase}/status`, { signal: timeoutSignal(1200) });
      if (resNode.ok) {
        this.isGatewayLive = true;
        this._connState = 'gw';
        this.renderConnectionStatus();
        return;
      }
    } catch (e) {
      // Gateway not running
    }

    // Fallback Standalone Simulation Mode
    this.isBackendLive = false;
    this.isGatewayLive = false;
    this._connState = 'sim';
    this.renderConnectionStatus();
  },

  toast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast toast-${type || 'info'}`;
    const icon = type === 'success' ? '✅' : (type === 'error' ? '⚠️' : 'ℹ️');
    toast.innerHTML = `<span>${icon}</span> <span>${message}</span>`;

    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px)';
      setTimeout(() => toast.remove(), 300);
    }, 3500);
  }
};

window.App = App;
document.addEventListener('DOMContentLoaded', () => App.init());
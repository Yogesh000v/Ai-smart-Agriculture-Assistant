/* Login activity tracking (works offline in localStorage). */
const LoginLog = {
  KEY: 'agri_login_log',
  read() { try { return JSON.parse(localStorage.getItem(this.KEY)) || []; } catch (e) { return []; } },
  record(user, method) {
    const entry = {
      time: new Date().toISOString(), name: user.full_name, email: user.email, role: user.role,
      farm: user.farm_name, method, device: navigator.userAgent.replace(/\(.*?\)/, '').slice(0, 60),
      platform: navigator.platform, tz: Intl.DateTimeFormat().resolvedOptions().timeZone
    };
    const log = this.read(); log.unshift(entry);
    localStorage.setItem(this.KEY, JSON.stringify(log.slice(0, 200)));
  },

  decorateModal() {
    const card = document.querySelector('#authModal .auth-modal-card');
    if (!card) return;
    card.classList.remove('auth-split');
    const hero = card.querySelector('.auth-hero');
    if (hero) hero.remove();
  },

  init() {
    this.decorateModal();
    const A = window.Auth;
    if (A && typeof A.saveSession === 'function') {
      const origSave = A.saveSession.bind(A);
      A.saveSession = (u, t) => { origSave(u, t); try { this.record(u, /^(local|simulated)/.test(String(t)) ? 'offline' : 'backend'); } catch (err) { console.warn('[LoginLog] skipped:', err); } };
    }
  }
};
window.LoginLog = LoginLog;
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => LoginLog.init());
} else {
  LoginLog.init();
}

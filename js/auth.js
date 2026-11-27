/**
 * ============================================================================
 * AI Smart Agriculture Assistant - Authentication & User Profile Controller
 * Handles user signup, login, session token persistence, and header widgets.
 * Full Offline & Online Support with Local Storage Account Database.
 * ============================================================================
 */

const Store = {
  mem: {},
  get(k) { try { return localStorage.getItem(k); } catch (e) { return this.mem[k] ?? null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { this.mem[k] = v; } },
  remove(k) { try { localStorage.removeItem(k); } catch (e) { delete this.mem[k]; } }
};

const LocalUsers = {
  KEY: 'agri_registered_users',

  getAll() {
    const defaults = [
      {
        id: 2,
        full_name: "Suresh Kumar (Customer / Kisan)",
        email: "kisan@agrotech.com",
        password: "UserPass123!",
        role: "Customer / Buyer",
        farm_name: "Suresh Kisan Farm",
        phone: "+91 91234 56789",
        created_at: new Date().toISOString()
      }
    ];

    try {
      let data = JSON.parse(Store.get(this.KEY));
      if (Array.isArray(data) && data.length > 0) {
        // Public accounts are strictly Buyer or Farmer roles
        const allowedRoles = new Set(['customer / buyer', 'farmer / seller']);
        data = data.filter(u => allowedRoles.has(String(u.role || '').toLowerCase()) && String(u.email || '').toLowerCase() !== 'kisan@agrotech.com');
        // Ensure default accounts exist
        defaults.forEach(def => {
          if (!data.some(u => u.email.toLowerCase().trim() === def.email.toLowerCase().trim())) {
            data.push(def);
          }
        });
        this.saveAll(data);
        return data;
      }
    } catch (e) {}

    this.saveAll(defaults);
    return defaults;
  },

  saveAll(users) {
    Store.set(this.KEY, JSON.stringify(users));
  },

  register(userData) {
    const users = this.getAll();
    const cleanEmail = userData.email.toLowerCase().trim();

    if (users.some(u => u.email.toLowerCase().trim() === cleanEmail)) {
      return { ok: false, error: "This email is already registered. Please sign in instead." };
    }

    const newUser = {
      id: Date.now(),
      full_name: userData.full_name.trim(),
      email: cleanEmail,
      password: userData.password,
      // Standard public roles only
      role: /farmer|seller|kisan/i.test(String(userData.role || '')) ? "Farmer / Seller" : "Customer / Buyer",
      farm_name: userData.farm_name ? userData.farm_name.trim() : "My Agricultural Farm",
      phone: userData.phone ? userData.phone.trim() : "",
      created_at: new Date().toISOString()
    };

    users.push(newUser);
    this.saveAll(users);

    const { password: _, ...safeUser } = newUser;
    return { ok: true, user: safeUser };
  },

  login(email, password) {
    const users = this.getAll();
    const cleanEmail = email.toLowerCase().trim();
    const user = users.find(u => u.email.toLowerCase().trim() === cleanEmail);

    if (!user || user.password !== password) {
      return { ok: false, error: "Incorrect email or password." };
    }

    const { password: _, ...safeUser } = user;
    return { ok: true, user: safeUser };
  }
};

const Auth = {
  currentUser: null,
  token: null,

  _isAllowedPublicRole(u) {
    if (!u) return false;
    const r = String(u.role || '').toLowerCase();
    return r === 'customer / buyer' || r === 'farmer / seller';
  },

  init() {
    this.loadSession();
    this.bindModalEvents();
    this.bindForms();
    document.addEventListener('langchange', () => this.updateHeaderWidget());
  },

  loadSession() {
    const savedUser = Store.get('agri_auth_user');
    const savedToken = Store.get('agri_auth_token');

    if (savedUser && savedToken) {
      try {
        this.currentUser = JSON.parse(savedUser);
        this.token = savedToken;
        this.updateHeaderProfile();
      } catch (e) {
        this.clearSession();
      }
    } else {
      this.updateHeaderProfile();
    }
  },

  saveSession(user, token) {
    this.currentUser = user;
    this.token = token;
    Store.set('agri_auth_user', JSON.stringify(user));
    Store.set('agri_auth_token', token);
    this._justLoggedIn = true;
    this.updateHeaderProfile();
    this._notifyModules(true);
  },

  /** Tells the other modules the login changed. One module failing must never break the login itself. */
  _notifyModules(signedIn) {
    const safe = (fn) => { try { fn(); } catch (err) { console.error('[Auth] module update failed:', err); } };
    safe(() => {
      if (window.Market && typeof window.Market.onAuthChange === 'function') {
        window.Market.onAuthChange();
      } else if (window.Market && typeof window.Market.render === 'function') {
        window.Market.updateCartBadge();
        window.Market.render();
      }
    });
  },

  clearSession() {
    // end the login on the server too, so a copied token stops working
    try {
      const t = this.token;
      if (t && !/^(local|simulated)/.test(String(t)) && window.App && App.apiBase)
        fetch(App.apiBase + '/api/auth/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + t } }).catch(() => {});
    } catch (e) {}
    this.currentUser = null;
    this.token = null;
    Store.remove('agri_auth_user');
    Store.remove('agri_auth_token');
    this.updateHeaderProfile();
    this._notifyModules(false);
  },

  bindModalEvents() {
    const modal = document.getElementById('authModal');
    const closeBtn = document.getElementById('closeAuthModalBtn');
    const switchLogin = document.getElementById('switchLoginBtn');
    const switchRegister = document.getElementById('switchRegisterBtn');
    const quickDemoBtn = document.getElementById('quickDemoLoginBtn');
    const quickUserBtn = document.getElementById('quickUserLoginBtn');

    if (closeBtn && modal) {
      closeBtn.addEventListener('click', () => this.hideModal());
      // Use mousedown on backdrop so dragging text out of an input never accidentally closes the modal
      modal.addEventListener('mousedown', (e) => {
        if (e.target === modal) this.hideModal();
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && modal.style.display === 'flex') this.hideModal();
      });
    }

    if (switchLogin && switchRegister) {
      switchLogin.addEventListener('click', () => this.toggleTab('login'));
      switchRegister.addEventListener('click', () => this.toggleTab('register'));
    }

    if (quickUserBtn) {
      quickUserBtn.addEventListener('click', () => {
        const emailEl = document.getElementById('loginEmail');
        const passEl = document.getElementById('loginPassword');
        if (emailEl) emailEl.value = 'kisan@agrotech.com';
        if (passEl) passEl.value = 'UserPass123!';
        const submitBtn = document.getElementById('submitLoginBtn');
        if (submitBtn) submitBtn.click();
      });
    }

    if (quickDemoBtn) {
      quickDemoBtn.addEventListener('click', () => {
        const emailEl = document.getElementById('loginEmail');
        const passEl = document.getElementById('loginPassword');
        if (emailEl) emailEl.value = 'kisan@agrotech.com';
        if (passEl) passEl.value = 'UserPass123!';
        const submitBtn = document.getElementById('submitLoginBtn');
        if (submitBtn) submitBtn.click();
      });
    }
  },

  showModal(tab = 'login') {
    const modal = document.getElementById('authModal');
    if (modal) {
      clearTimeout(this._hideTimer);
      modal.classList.remove('auth-closing');
      modal.style.display = 'flex';
      this.clearFormErrors();
      this.toggleTab(tab);
    }
  },

  hideModal() {
    const modal = document.getElementById('authModal');
    if (modal && modal.style.display !== 'none') {
      clearTimeout(this._hideTimer);
      modal.classList.add('auth-closing');
      this._hideTimer = setTimeout(() => {
        modal.style.display = 'none';
        modal.classList.remove('auth-closing');
      }, 450);
    }
    this.clearFormErrors();
  },

  showFormError(elId, message) {
    const el = document.getElementById(elId);
    if (!el) return;
    el.innerHTML = `<span style="font-size:1.05rem">⚠️</span><span></span>`;
    el.lastElementChild.textContent = message;
    el.className = 'auth-err-box';
    el.style.cssText = 'display:flex;';
    el.classList.remove('shake');
    void el.offsetWidth;
    el.classList.add('shake');
  },

  clearFormErrors() {
    ['authLoginErr', 'authRegErr'].forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.style.display = 'none';
        el.textContent = '';
        el.classList.remove('shake');
      }
    });
  },

  toggleTab(tab) {
    const loginForm = document.getElementById('loginForm');
    const regForm = document.getElementById('registerForm');
    const switchLogin = document.getElementById('switchLoginBtn');
    const switchRegister = document.getElementById('switchRegisterBtn');
    const switchWrap = document.querySelector('#authModal .auth-tab-switch');
    const title = document.getElementById('authModalTitle');

    this.clearFormErrors();
    if (loginForm) loginForm.classList.remove('auth-enter-left', 'auth-enter-right');
    if (regForm) regForm.classList.remove('auth-enter-left', 'auth-enter-right');
    if (switchWrap) switchWrap.classList.toggle('is-reg', tab !== 'login');

    if (tab === 'login') {
      if (regForm) regForm.style.display = 'none';
      if (loginForm) { loginForm.style.display = 'block'; void loginForm.offsetWidth; loginForm.classList.add('auth-enter-left'); }
      if (switchLogin) switchLogin.classList.add('active');
      if (switchRegister) switchRegister.classList.remove('active');
      if (title) {
        title.textContent = 'Sign In to Smart Agro-Tech';
        title.classList.remove('auth-title-swap'); void title.offsetWidth; title.classList.add('auth-title-swap');
      }
    } else {
      if (loginForm) loginForm.style.display = 'none';
      if (regForm) { regForm.style.display = 'block'; void regForm.offsetWidth; regForm.classList.add('auth-enter-right'); }
      if (switchLogin) switchLogin.classList.remove('active');
      if (switchRegister) switchRegister.classList.add('active');
      if (title) {
        title.textContent = 'Create Agricultural Account';
        title.classList.remove('auth-title-swap'); void title.offsetWidth; title.classList.add('auth-title-swap');
      }
    }
  },

  errText(data, fallback) {
    const d = data && data.detail;
    if (typeof d === 'string') return d;
    if (Array.isArray(d) && d[0] && d[0].msg) return d[0].msg;
    return fallback;
  },

  /** POST to the backend. Never throws. reachable=false means "use offline mode". */
  async backendCall(path, body) {
    if (!window.App) return { reachable: false };
    const isLocalApi = /127\.0\.0\.1|localhost/.test(App.apiBase);
    try {
      const res = await fetch(`${App.apiBase}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: window.timeoutSignal ? window.timeoutSignal(isLocalApi ? 6000 : 25000) : undefined
      });
      let data = null;
      try { data = await res.json(); } catch (e) {}
      return { reachable: true, ok: res.ok, status: res.status, data };
    } catch (e) {
      return { reachable: false };
    }
  },

  bindForms() {
    const toast = (m, t) => { if (window.App?.toast) App.toast(m, t); };

    // 1. Login Form Submit
    const loginForm = document.getElementById('loginForm');
    if (loginForm) {
      loginForm.querySelectorAll('input').forEach(inp => {
        inp.addEventListener('input', () => this.clearFormErrors());
      });

      loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.clearFormErrors();

        const emailEl = document.getElementById('loginEmail');
        const passEl = document.getElementById('loginPassword');
        const email = emailEl?.value.trim();
        const password = passEl?.value;
        const submitBtn = document.getElementById('submitLoginBtn');

        if (!email || !password) {
          const msg = "Please fill in email and password.";
          this.showFormError('authLoginErr', msg);
          return toast(msg, "error");
        }

        if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Verifying...'; }

        try {
          // a) Shared backend account (works on every device)
          const r = await this.backendCall('/api/auth/login', { email, password });
          if (r.reachable && r.ok && r.data && r.data.user) {
            if (!this._isAllowedPublicRole(r.data.user)) {
              const msg = 'Incorrect email or password.';
              this.showFormError('authLoginErr', msg);
              if (passEl) { passEl.value = ''; passEl.focus(); }
              return toast(msg, 'error');
            }
            this.saveSession(r.data.user, r.data.token || ('backend-token-' + Date.now()));
            this.hideModal();
            return toast(r.data.message || `Welcome back, ${r.data.user.full_name}!`, "success");
          }

          // b) Offline / demo accounts stored in this browser
          if (!r.reachable) {
            const local = LocalUsers.login(email, password);
            if (local.ok) {
              if (!this._isAllowedPublicRole(local.user)) {
                const msg = 'Incorrect email or password.';
                this.showFormError('authLoginErr', msg);
                if (passEl) { passEl.value = ''; passEl.focus(); }
                return toast(msg, 'error');
              }
              this.saveSession(local.user, 'local-token-' + Date.now());
              this.hideModal();
              return toast(`Welcome back, ${local.user.full_name}!`, "success");
            }
          }

          // c) Failed everywhere - keep modal open, show clear inline error & toast
          let msg = 'Incorrect email or password.';
          if (r.reachable && r.status === 429) msg = this.errText(r.data, msg);
          this.showFormError('authLoginErr', msg);
          if (passEl) { passEl.value = ''; passEl.focus(); }
          toast(msg, "error");
        } finally {
          if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = 'Sign In'; }
        }
      });
    }

    // 2. Register Form Submit
    const regForm = document.getElementById('registerForm');
    if (regForm) {
      regForm.querySelectorAll('input, select').forEach(inp => {
        inp.addEventListener('input', () => this.clearFormErrors());
      });

      const roleCards = document.querySelectorAll('#regRoleCards .auth-role-card');
      const roleHidden = document.getElementById('regRole');
      const farmInput = document.getElementById('regFarmName');
      const farmLabel = document.getElementById('regFarmLabel');
      roleCards.forEach(card => {
        card.addEventListener('click', () => {
          const rVal = card.getAttribute('data-role') || 'Customer / Buyer';
          roleCards.forEach(c => c.classList.toggle('active', c === card));
          if (roleHidden) roleHidden.value = rVal;
          const isFarmer = /farmer/i.test(rVal);
          if (farmLabel) farmLabel.textContent = isFarmer ? 'Farm / Estate Name' : 'Delivery City / Farm Name';
          if (farmInput) farmInput.placeholder = isFarmer ? 'e.g. GreenHorizon Sector 4' : 'e.g. Sonipat / Local Area';
        });
      });

      const eyeOnSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>';
      const eyeOffSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" x2="22" y1="2" y2="22"/></svg>';
      const bindPwToggle = (btnId, inpEl) => {
        const b = document.getElementById(btnId);
        if (!b || !inpEl) return;
        b.addEventListener('click', () => {
          const show = inpEl.type === 'password';
          inpEl.type = show ? 'text' : 'password';
          b.innerHTML = show ? eyeOffSvg : eyeOnSvg;
        });
      };

      const pwIn = document.getElementById('regPassword');
      const pwFill = document.getElementById('regPwStrengthFill');
      const pwLbl = document.getElementById('regPwStrengthLabel');
      bindPwToggle('loginPwToggleBtn', document.getElementById('loginPassword'));
      bindPwToggle('regPwToggleBtn', pwIn);
      if (pwIn && pwFill && pwLbl) {
        pwIn.addEventListener('input', () => {
          const v = pwIn.value || '';
          let score = 0;
          if (v.length >= 6) score++;
          if (v.length >= 10) score++;
          if (/[A-Z]/.test(v) && /[0-9!@#$%^&*]/.test(v)) score++;
          const cfg = [
            { w: '0%', bg: 'transparent', t: 'Min. 6 chars', c: 'var(--text-muted)' },
            { w: '36%', bg: '#ef4444', t: 'Weak', c: '#f87171' },
            { w: '70%', bg: '#f59e0b', t: 'Good', c: '#fbbf24' },
            { w: '100%', bg: '#10b981', t: 'Strong', c: '#34d399' }
          ][v.length === 0 ? 0 : Math.max(1, score)];
          pwFill.style.width = cfg.w;
          pwFill.style.background = cfg.bg;
          pwLbl.textContent = cfg.t;
          pwLbl.style.color = cfg.c;
        });
      }

      const goLoginLink = document.getElementById('authGoLoginLink');
      if (goLoginLink) {
        goLoginLink.addEventListener('click', () => this.toggleTab('login'));
      }

      regForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.clearFormErrors();

        const fullName = document.getElementById('regFullName')?.value.trim();
        const email = document.getElementById('regEmail')?.value.trim();
        const phone = document.getElementById('regPhone')?.value.trim() || '';
        const role = document.getElementById('regRole')?.value;
        const farmName = document.getElementById('regFarmName')?.value.trim() || 'GreenHorizon Sector 4';
        const password = document.getElementById('regPassword')?.value;
        const submitBtn = document.getElementById('submitRegisterBtn');

        if (!fullName || !email || !password) {
          const msg = "Please fill in all required fields.";
          this.showFormError('authRegErr', msg);
          return toast(msg, "error");
        }
        if (password.length < 6) {
          const msg = "Password must be at least 6 characters.";
          this.showFormError('authRegErr', msg);
          return toast(msg, "error");
        }

        if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Creating Account...'; }

        try {
          const r = await this.backendCall('/api/auth/signup', {
            full_name: fullName, email, password, role, farm_name: farmName, phone
          });

          if (r.reachable && r.ok && r.data && r.data.user) {
            this.saveSession(r.data.user, r.data.token || ('backend-token-' + Date.now()));
            this.hideModal();
            return toast(r.data.message || `Account created! Welcome, ${fullName}.`, "success");
          }
          // Backend answered with a real validation error (e.g. email already used) - don't create a local duplicate
          if (r.reachable && !r.ok) {
            const msg = this.errText(r.data, "Registration failed.");
            this.showFormError('authRegErr', msg);
            return toast(msg, "error");
          }

          // Backend not reachable (or has no auth API) -> register in this browser only
          const result = LocalUsers.register({ full_name: fullName, email, password, role, farm_name: farmName, phone });
          if (result.ok) {
            this.saveSession(result.user, 'local-token-' + Date.now());
            this.hideModal();
            toast(`Account created! Welcome to Smart Agriculture, ${fullName}.`, "success");
          } else {
            this.showFormError('authRegErr', result.error);
            toast(result.error, "error");
          }
        } finally {
          if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = 'Create Farm Account'; }
        }
      });
    }
  },

  updateHeaderProfile() {
    const reveal = !!this._justLoggedIn;
    this._justLoggedIn = false;
    const showOrders = !!(this.currentUser && this.token && this._isAllowedPublicRole(this.currentUser));
    const ordersBtn = document.getElementById('navBtnOrders');
    if (ordersBtn) {
      ordersBtn.style.display = showOrders ? 'inline-flex' : 'none';
      if (showOrders && reveal) {
        ordersBtn.classList.remove('auth-tab-reveal');
        void ordersBtn.offsetWidth;
        ordersBtn.classList.add('auth-tab-reveal');
        setTimeout(() => ordersBtn.classList.remove('auth-tab-reveal'), 800);
      }
    }
    if (!showOrders && window.App && App.activeTab === 'tab-orders') {
      App.switchTab('tab-telemetry');
    }

    const widget = document.getElementById('authHeaderWidget');
    if (!widget) return;

    if (this.currentUser && this._isAllowedPublicRole(this.currentUser)) {
      const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
      const nameParts = (this.currentUser.full_name || 'Farmer').trim().split(/\s+/);
      const initials = nameParts.length > 1
        ? (nameParts[0][0] + nameParts[nameParts.length - 1][0]).toUpperCase()
        : nameParts[0].substring(0, 2).toUpperCase();

      const isFarmer = /farmer|seller|kisan/i.test(String(this.currentUser.role || ''));
      const roleText = this.currentUser.role || (isFarmer ? 'Farmer / Seller' : 'Customer / Buyer');
      const roleIco = isFarmer ? '🌾' : '🛒';
      const roleBg = isFarmer ? '#10b981' : '#3b82f6';
      const roleBadge = `<span style="background:${roleBg}; color:#fff; font-size:0.62rem; padding:0.12rem 0.42rem; border-radius:4px; font-weight:700;">${roleIco} ${esc(roleText)}</span>`;
      const avatarGradient = isFarmer ? 'linear-gradient(135deg, #10b981, #047857)' : 'linear-gradient(135deg, #3b82f6, #1d4ed8)';
      const farmTag = this.currentUser.farm_name ? `<div style="font-size:0.68rem; color:#34d399; font-weight:600; margin-top:2px;">🏡 ${esc(this.currentUser.farm_name)}</div>` : '';

      let activeOrdersCount = 0;
      try {
        const allOrd = JSON.parse(localStorage.getItem('agri_orders') || '[]');
        activeOrdersCount = allOrd.filter(o => o.buyer === this.currentUser.email && ['Placed', 'Packed', 'Out for Delivery'].includes(o.status || 'Placed')).length;
      } catch (err) {}

      widget.innerHTML = `
        <div class="profile-dropdown-wrapper" id="profileDropdownWrapper">
          <button class="profile-trigger-btn" id="profileTriggerBtn" type="button" aria-haspopup="true" aria-expanded="false" title="Click to open profile menu">
            <div class="profile-avatar-pill" style="background:${avatarGradient};">
              ${initials}
            </div>
            <div class="profile-name-tag">
              <div class="profile-name-text">${esc(this.currentUser.full_name)}</div>
              <div class="profile-role-sub">
                ${roleBadge}
              </div>
            </div>
            <span class="profile-chevron">▼</span>
          </button>

          <div class="profile-menu-dropdown" id="profileMenuDropdown" role="menu">
            <div class="pmenu-header" style="padding:0 0 .75rem;border-bottom:1px solid #222227;margin-bottom:.65rem;background:transparent;">
              <div class="pmenu-avatar-large" style="background:${avatarGradient};width:44px;height:44px;font-size:.95rem;">
                ${initials}
              </div>
              <div class="pmenu-user-details" style="min-width:0;">
                <div class="pmenu-name" style="font-size:.95rem;">${esc(this.currentUser.full_name)}</div>
                <div class="pmenu-email" style="font-size:.73rem;color:#8b8b94;">${esc(this.currentUser.email)}</div>
                <div style="margin-top:.28rem;">${roleBadge}</div>
              </div>
            </div>

            <div class="pmenu-adm-box">
              <div class="pmenu-adm-row"><span>Farm</span><span>${esc(this.currentUser.farm_name || '—')}</span></div>
              <div class="pmenu-adm-row"><span>Phone</span><span>${esc(this.currentUser.phone || '—')}</span></div>
              <div class="pmenu-adm-row"><span>Orders</span><button type="button" id="pmenuOrdersBtn" class="pmenu-count-pill ${activeOrdersCount > 0 ? 'has-active' : ''}" style="cursor:pointer;border:none;">${activeOrdersCount} Active</button></div>
            </div>

            <div class="pmenu-adm-actions">
              <button class="pmenu-adm-btn" id="pmenuMarketBtn" type="button">🛒 Marketplace</button>
              <button class="pmenu-adm-btn" id="pmenuMyListingsBtn" type="button">🌱 My Listings</button>
              <button class="pmenu-adm-btn" id="pmenuCropBtn" type="button">🌾 Crop AI</button>
              <button class="pmenu-adm-btn" id="pmenuWeatherBtn" type="button">🌤️ Irrigation</button>
              <button class="pmenu-adm-btn" id="pmenuEditProfileBtn" type="button" style="border-color:rgba(16,185,129,.4);color:#10b981;">✏️ Edit Profile</button>
              <button class="pmenu-adm-btn" id="pmenuChangePwdBtn" type="button" style="border-color:rgba(59,130,246,.4);color:#60a5fa;">🔒 Password</button>
            </div>

            <button class="pmenu-logout-btn" id="pmenuLogoutBtn" type="button" style="width:100%;margin-top:.5rem;">
              <span>🚪</span> ${window.I18N ? I18N.t('pmenu_signout') : 'Sign Out'}
            </button>
          </div>
        </div>
      `;

      // Setup Click / Toggle Handlers
      const wrapper = document.getElementById('profileDropdownWrapper');
      const trigger = document.getElementById('profileTriggerBtn');
      if (trigger && reveal) {
        trigger.classList.add('auth-profile-reveal');
        setTimeout(() => trigger.classList.remove('auth-profile-reveal'), 800);
      }

      const toggleMenu = (e) => {
        if (e) e.stopPropagation();
        const isOpen = wrapper.classList.contains('open');
        if (isOpen) {
          wrapper.classList.remove('open');
          trigger.setAttribute('aria-expanded', 'false');
        } else {
          wrapper.classList.add('open');
          trigger.setAttribute('aria-expanded', 'true');
        }
      };

      const closeMenu = () => {
        if (wrapper && wrapper.classList.contains('open')) {
          wrapper.classList.remove('open');
          trigger.setAttribute('aria-expanded', 'false');
        }
      };

      if (trigger && wrapper) {
        trigger.onclick = toggleMenu;
      }

      // Close on document outside click
      if (!this._profileDocClickHandler) {
        this._profileDocClickHandler = (e) => {
          const w = document.getElementById('profileDropdownWrapper');
          if (w && !w.contains(e.target)) {
            w.classList.remove('open');
            const t = document.getElementById('profileTriggerBtn');
            if (t) t.setAttribute('aria-expanded', 'false');
          }
        };
        document.addEventListener('click', this._profileDocClickHandler);
      }

      // Close on Escape key
      if (!this._profileDocKeyHandler) {
        this._profileDocKeyHandler = (e) => {
          if (e.key === 'Escape') {
            const w = document.getElementById('profileDropdownWrapper');
            if (w) {
              w.classList.remove('open');
              const t = document.getElementById('profileTriggerBtn');
              if (t) t.setAttribute('aria-expanded', 'false');
            }
          }
        };
        document.addEventListener('keydown', this._profileDocKeyHandler);
      }

      const cropBtn = document.getElementById('pmenuCropBtn');
      if (cropBtn) {
        cropBtn.onclick = () => {
          closeMenu();
          if (window.App?.switchTab) window.App.switchTab('tab-crop');
        };
      }

      const marketBtn = document.getElementById('pmenuMarketBtn');
      if (marketBtn) {
        marketBtn.onclick = () => {
          closeMenu();
          if (window.App?.switchTab) window.App.switchTab('tab-market');
        };
      }

      const myListingsBtn = document.getElementById('pmenuMyListingsBtn');
      if (myListingsBtn) {
        myListingsBtn.onclick = () => {
          closeMenu();
          if (window.App?.switchTab) window.App.switchTab('tab-market');
          if (window.Market) {
            Market.cat = 'My Listings';
            Market.render(true);
          }
        };
      }

      const ordersBtn = document.getElementById('pmenuOrdersBtn');
      if (ordersBtn) {
        ordersBtn.onclick = () => {
          closeMenu();
          if (window.App?.switchTab) window.App.switchTab('tab-orders');
        };
      }

      const weatherBtn = document.getElementById('pmenuWeatherBtn');
      if (weatherBtn) {
        weatherBtn.onclick = () => {
          closeMenu();
          if (window.App?.switchTab) window.App.switchTab('tab-irrigation');
        };
      }

      const diagBtn = document.getElementById('pmenuDiagnosticsBtn');
      if (diagBtn) {
        diagBtn.onclick = () => {
          closeMenu();
          if (window.App?.switchTab) window.App.switchTab('tab-disease');
        };
      }

      const editProfBtn = document.getElementById('pmenuEditProfileBtn');
      if (editProfBtn) {
        editProfBtn.onclick = () => {
          closeMenu();
          this.openEditProfileModal();
        };
      }

      const chgPwdBtn = document.getElementById('pmenuChangePwdBtn');
      if (chgPwdBtn) {
        chgPwdBtn.onclick = () => {
          closeMenu();
          this.openChangePasswordModal();
        };
      }

      const logoutBtn = document.getElementById('pmenuLogoutBtn');
      if (logoutBtn) {
        logoutBtn.onclick = () => {
          closeMenu();
          this.clearSession();
          if (window.App?.toast) App.toast("Signed out successfully.", "info");
        };
      }
    } else {
      widget.innerHTML = `
        <button class="auth-cta-btn" id="openAuthModalBtn" type="button">
          <span class="auth-cta-ico" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
          </span>
          <span class="auth-cta-label">${window.I18N ? I18N.t('auth_signin') : 'Sign In'}</span>
          <span class="auth-cta-chip">${window.I18N ? I18N.t('auth_register') : 'Register'}</span>
        </button>
      `;

      const openBtn = document.getElementById('openAuthModalBtn');
      if (openBtn) {
        openBtn.addEventListener('click', (e) => {
          const tab = e.target && e.target.closest('.auth-cta-chip') ? 'register' : 'login';
          this.showModal(tab);
        });
      }
    }
  },

  _openProfileSubModal(innerHtml) {
    let box = document.getElementById('authActionModal');
    if (!box) {
      box = document.createElement('div');
      box.id = 'authActionModal';
      box.className = 'modal-backdrop';
      document.body.appendChild(box);
      box.addEventListener('click', ev => {
        if (ev.target === box || ev.target.closest('[data-close-auth-sub]')) {
          box.style.display = 'none';
        }
      });
    }
    box.innerHTML = `<div class="auth-modal-card mk-modal" style="max-width:460px;width:94%;">${innerHtml}</div>`;
    box.style.display = 'flex';
    return box;
  },

  openEditProfileModal() {
    if (!this.currentUser) return;
    const u = this.currentUser;
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const savedAddr = u.address || Store.get(`agri_default_address_${u.email}`) || '';
    const box = this._openProfileSubModal(`
      <div class="auth-body" style="padding:1.4rem;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1rem; border-bottom:1px solid var(--border-color); padding-bottom:0.7rem;">
          <h3 style="margin:0; font-size:1.15rem; font-weight:800;">✏️ Edit Profile &amp; Delivery Address</h3>
          <button class="icon-btn" type="button" data-close-auth-sub="1">✕</button>
        </div>
        <div style="margin-bottom:0.75rem;">
          <label class="form-label" style="font-size:0.8rem;">Full Name</label>
          <input class="form-control" id="epName" value="${esc(u.full_name || '')}">
        </div>
        <div class="grid-2" style="gap:0.6rem; margin-bottom:0.75rem;">
          <div>
            <label class="form-label" style="font-size:0.8rem;">Phone Number</label>
            <input class="form-control" id="epPhone" value="${esc(u.phone || '')}" placeholder="10-digit mobile">
          </div>
          <div>
            <label class="form-label" style="font-size:0.8rem;">Farm / Business Name</label>
            <input class="form-control" id="epFarm" value="${esc(u.farm_name || '')}" placeholder="e.g. GreenHorizon Farm">
          </div>
        </div>
        <div style="margin-bottom:1rem;">
          <label class="form-label" style="font-size:0.8rem;">Default Delivery Address</label>
          <textarea class="form-control" id="epAddress" rows="2" placeholder="Village / Street, District, State, PIN">${esc(savedAddr)}</textarea>
        </div>
        <div style="display:flex; gap:0.5rem;">
          <button class="btn btn-secondary" type="button" style="flex:1;" data-close-auth-sub="1">Cancel</button>
          <button class="btn btn-primary" type="button" id="epSaveBtn" style="flex:2;">💾 Save Profile</button>
        </div>
      </div>
    `);

    document.getElementById('epSaveBtn').onclick = async () => {
      const full_name = (document.getElementById('epName').value || '').trim();
      const phone = (document.getElementById('epPhone').value || '').trim();
      const farm_name = (document.getElementById('epFarm').value || '').trim();
      const address = (document.getElementById('epAddress').value || '').trim();
      if (!full_name) {
        if (window.App?.toast) App.toast('Full name cannot be empty.', 'error');
        return;
      }

      if (this.token && !/^(local|simulated)/.test(String(this.token)) && window.App?.apiBase) {
        try {
          const r = await fetch(`${App.apiBase}/api/auth/profile`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.token}` },
            body: JSON.stringify({ full_name, phone, farm_name })
          });
          if (r.ok) {
            const data = await r.json();
            if (data.user) Object.assign(this.currentUser, data.user);
          }
        } catch (err) {}
      }

      this.currentUser.full_name = full_name;
      this.currentUser.phone = phone;
      this.currentUser.farm_name = farm_name;
      this.currentUser.address = address;
      Store.set('agri_auth_user', JSON.stringify(this.currentUser));
      Store.set(`agri_default_address_${this.currentUser.email}`, address);
      try {
        localStorage.setItem('agri_delivery_saved', JSON.stringify({ name: full_name, phone, address }));
      } catch (err) {}

      const users = LocalUsers.getAll();
      const idx = users.findIndex(x => x.email.toLowerCase() === this.currentUser.email.toLowerCase());
      if (idx >= 0) {
        users[idx].full_name = full_name;
        users[idx].phone = phone;
        users[idx].farm_name = farm_name;
        users[idx].address = address;
        LocalUsers.saveAll(users);
      }

      box.style.display = 'none';
      this.updateHeaderProfile();
      if (window.App?.toast) App.toast('✅ Profile & delivery address saved!', 'success');
    };
  },

  openChangePasswordModal() {
    if (!this.currentUser) return;
    const box = this._openProfileSubModal(`
      <div class="auth-body" style="padding:1.4rem;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1rem; border-bottom:1px solid var(--border-color); padding-bottom:0.7rem;">
          <h3 style="margin:0; font-size:1.15rem; font-weight:800;">🔒 Change Password</h3>
          <button class="icon-btn" type="button" data-close-auth-sub="1">✕</button>
        </div>
        <div style="margin-bottom:0.75rem;">
          <label class="form-label" style="font-size:0.8rem;">Current Password</label>
          <input class="form-control" id="cpCur" type="password" placeholder="Enter current password">
        </div>
        <div style="margin-bottom:0.75rem;">
          <label class="form-label" style="font-size:0.8rem;">New Password (6+ chars)</label>
          <input class="form-control" id="cpNew" type="password" placeholder="Enter new password">
        </div>
        <div style="margin-bottom:1rem;">
          <label class="form-label" style="font-size:0.8rem;">Confirm New Password</label>
          <input class="form-control" id="cpConf" type="password" placeholder="Re-enter new password">
        </div>
        <div style="display:flex; gap:0.5rem;">
          <button class="btn btn-secondary" type="button" style="flex:1;" data-close-auth-sub="1">Cancel</button>
          <button class="btn btn-primary" type="button" id="cpSaveBtn" style="flex:2;">🔐 Update Password</button>
        </div>
      </div>
    `);

    document.getElementById('cpSaveBtn').onclick = async () => {
      const cur = document.getElementById('cpCur').value;
      const nw = document.getElementById('cpNew').value;
      const cf = document.getElementById('cpConf').value;
      if (!cur || nw.length < 6) {
        if (window.App?.toast) App.toast('New password must be at least 6 characters.', 'error');
        return;
      }
      if (nw !== cf) {
        if (window.App?.toast) App.toast('New password and confirmation do not match.', 'error');
        return;
      }

      if (this.token && !/^(local|simulated)/.test(String(this.token)) && window.App?.apiBase) {
        try {
          const r = await fetch(`${App.apiBase}/api/auth/change-password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.token}` },
            body: JSON.stringify({ current_password: cur, new_password: nw })
          });
          const data = await r.json().catch(() => ({}));
          if (!r.ok) {
            if (window.App?.toast) App.toast(data.detail || 'Could not change password.', 'error');
            return;
          }
        } catch (err) {}
      } else {
        const users = LocalUsers.getAll();
        const idx = users.findIndex(x => x.email.toLowerCase() === this.currentUser.email.toLowerCase());
        if (idx >= 0) {
          if (users[idx].password !== cur) {
            if (window.App?.toast) App.toast('Current password is incorrect.', 'error');
            return;
          }
          users[idx].password = nw;
          LocalUsers.saveAll(users);
        }
      }

      box.style.display = 'none';
      if (window.App?.toast) App.toast('🔐 Password updated successfully!', 'success');
    };
  }
};

window.LocalUsers = LocalUsers;
window.Auth = Auth;
document.addEventListener('DOMContentLoaded', () => Auth.init());

/**
 * ============================================================================
 * AI Smart Agriculture Assistant - Smart Irrigation Controller (JavaScript)
 * Manages solenoid valves, calculates water usage, and runs automated watering logic.
 * ============================================================================
 */

const IrrigationCtrl = {
  valves: {
    1: { id: 1, name: "Zone 1: Open Crop Field", active: false, timer: null, seconds: 0, litersToday: 460, autoOffMins: 30, remainingSec: 0, moistOffset: 0, etFactor: 110 },
    2: { id: 2, name: "Zone 2: Precision Greenhouse", active: false, timer: null, seconds: 0, litersToday: 180, autoOffMins: 30, remainingSec: 0, moistOffset: 6.5, etFactor: 45 },
    3: { id: 3, name: "Zone 3: Drip Orchard", active: false, timer: null, seconds: 0, litersToday: 290, autoOffMins: 30, remainingSec: 0, moistOffset: -2.2, etFactor: 70 }
  },
  autoModeEnabled: true,
  thresholdMoisture: Number(localStorage.getItem('agri_moist_threshold')) || 32,
  rainSkipActive: false,
  weatherData: null,
  unseenAlerts: 0,

  init() {
    this.bindValveSwitches();
    this.bindAutoToggle();
    this.bindThresholdSlider();
    this.bindTimerPills();
    this.startAutoCheckInterval();
    this.renderWeatherForecast();
    this.updateZoneMoisture(window.IoTMonitor?.currentTelemetry?.soil_moisture ?? 33.4);
    if (window.LiveWeather?.latestSync) this.syncWithWeather(window.LiveWeather.latestSync);
    this.updateIrrigationBadge();
    document.addEventListener('langchange', () => this.refreshLangUI());
  },

  refreshLangUI() {
    const t = (k, fb) => (window.I18N ? I18N.t(k) : fb);
    const statusTag = document.getElementById('autoStatusTag');
    if (statusTag) {
      statusTag.textContent = this.autoModeEnabled
        ? `ACTIVE (Threshold ${this.thresholdMoisture}%)`
        : t('irr_paused', 'PAUSED (Manual Only)');
    }
    [1, 2, 3].forEach(id => {
      const st = document.getElementById(`valveStatus${id}`);
      const v = this.valves[id];
      if (st && v) {
        st.innerHTML = v.active
          ? `<span style="color:#3b82f6; font-weight:700;">${t('v_irrigating', '● IRRIGATING (Flow: 45 L/min)')}</span>`
          : `<span style="color:var(--text-muted);">${t('v_standby', '● STANDBY (Closed)')}</span>`;
      }
    });
  },

  bindThresholdSlider() {
    const slider = document.getElementById('moistureThresholdSlider');
    const valLbl = document.getElementById('thresholdValLabel');
    const subEl = document.getElementById('irrSubThreshold');
    const statusTag = document.getElementById('autoStatusTag');

    const applyVal = (val) => {
      const num = Math.max(20, Math.min(55, Math.round(Number(val) || 32)));
      this.thresholdMoisture = num;
      localStorage.setItem('agri_moist_threshold', String(num));
      if (slider) slider.value = num;
      if (valLbl) valLbl.textContent = `${num}%`;
      if (subEl) subEl.textContent = `${num}%`;
      if (statusTag && this.autoModeEnabled) {
        statusTag.textContent = `ACTIVE (Threshold ${num}%)`;
      }
      this.updateZoneMoisture(window.IoTMonitor?.currentTelemetry?.soil_moisture ?? 33.4);
    };

    applyVal(this.thresholdMoisture);
    if (slider) {
      slider.addEventListener('input', (e) => applyVal(e.target.value));
    }
  },

  bindTimerPills() {
    document.querySelectorAll('.timer-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        const zoneId = Number(btn.dataset.zone);
        const mins = Number(btn.dataset.mins) || 30;
        const valve = this.valves[zoneId];
        if (!valve) return;
        valve.autoOffMins = mins;
        document.querySelectorAll(`.timer-pill[data-zone="${zoneId}"]`).forEach(p => {
          p.classList.toggle('active', Number(p.dataset.mins) === mins);
        });
        if (valve.active) {
          valve.remainingSec = mins * 60;
          this.updateCountdownUI(zoneId);
        }
      });
    });
  },

  updateCountdownUI(id) {
    const v = this.valves[id];
    const el = document.getElementById(`valveCountdown${id}`);
    if (!el || !v) return;
    if (!v.active) {
      el.textContent = 'Standby';
      el.classList.remove('running');
      el.style.color = '';
      return;
    }
    const rem = Math.max(0, v.remainingSec);
    const mm = String(Math.floor(rem / 60)).padStart(2, '0');
    const ss = String(rem % 60).padStart(2, '0');
    el.textContent = `⏱️ ${mm}:${ss} left`;
    el.classList.add('running');
    el.style.color = rem <= 60 ? '#f59e0b' : '#3b82f6';
  },

  updateZoneMoisture(baseMoisture) {
    const base = Number(baseMoisture);
    if (!Number.isFinite(base)) return;
    [1, 2, 3].forEach(id => {
      const v = this.valves[id];
      const badge = document.getElementById(`valveMoistBadge${id}`);
      const bar = document.getElementById(`valveMoistBar${id}`);
      if (!v || !badge || !bar) return;

      const bonus = v.active ? Math.min(10, v.seconds * 0.15) : 0;
      const pct = Math.max(10, Math.min(85, +(base + v.moistOffset + bonus).toFixed(1)));
      const isLow = pct < this.thresholdMoisture;
      const isMid = !isLow && pct < (this.thresholdMoisture + 8);
      const col = isLow ? '#ef4444' : isMid ? '#f59e0b' : '#10b981';

      badge.textContent = isLow ? `${pct}% ⚠️ Low` : `${pct}%`;
      badge.style.color = col;
      badge.style.background = `${col}22`;
      bar.style.width = `${Math.min(100, pct)}%`;
      bar.style.background = col;
    });
  },

  syncWithWeather(wx) {
    if (!wx) return;
    this.weatherData = wx;
    const et0 = Number(wx.et0 ?? 2.5);
    const rainProb = Number(wx.rainProb ?? 0);
    const wCode = Number(wx.wCode ?? 0);
    this.rainSkipActive = rainProb >= 40 || wCode >= 51;

    const banner = document.getElementById('irrWeatherSyncBanner');
    if (banner) {
      banner.classList.toggle('rain-skip', this.rainSkipActive);
      if (this.rainSkipActive) {
        banner.innerHTML = `
          <span>🌧️ <strong>Rain-Skip Active:</strong> Rain chance is <strong>${rainProb}%</strong> — Auto-irrigation paused to prevent waterlogging.</span>
          <span style="font-family:var(--font-mono); font-size:0.76rem;">ET₀: ${et0} mm/day</span>
        `;
      } else {
        banner.innerHTML = `
          <span>☀️ <strong>Weather Synced:</strong> Daily ET₀ is <strong>${et0} mm</strong> · Rain Chance <strong>${rainProb}%</strong> — Smart water needs updated below.</span>
          <span style="font-family:var(--font-mono); font-size:0.76rem;">Auto-Trigger Ready</span>
        `;
      }
    }

    [1, 2, 3].forEach(id => {
      const v = this.valves[id];
      const needEl = document.getElementById(`valveNeed${id}`);
      if (!v || !needEl) return;
      const rawLitres = Math.max(25, Math.round(et0 * v.etFactor));
      const adjLitres = this.rainSkipActive ? Math.round(rawLitres * 0.25) : rawLitres;
      needEl.innerHTML = this.rainSkipActive
        ? `🌧️ Rain-Skip: Reduced need <strong>~${adjLitres} L</strong> <span style="color:var(--text-muted);">(ET₀ ${et0} mm)</span>`
        : `💧 Today's Need: <strong>~${adjLitres} L</strong> <span style="color:var(--text-muted);">(from ET₀ ${et0} mm)</span>`;
    });
  },

  clearIrrigationNotif() {
    this.unseenAlerts = 0;
    this.updateIrrigationBadge();
  },

  updateIrrigationBadge() {
    const badge = document.getElementById('navIrrigationBadge');
    if (!badge) return;
    const count = this.unseenAlerts || 0;
    badge.textContent = count;
    if (count > 0) {
      if (badge.style.display === 'none' || this._lastIrrigNotif !== count) {
        badge.style.display = 'inline-flex';
        badge.style.animation = 'none';
        void badge.offsetWidth;
        badge.style.animation = '';
      }
    } else {
      badge.style.display = 'none';
    }
    this._lastIrrigNotif = count;
    const tabBtn = badge.closest ? badge.closest('.nav-tab-btn') : null;
    if (tabBtn) tabBtn.classList.toggle('has-notif', count > 0);
  },

  bindValveSwitches() {
    [1, 2, 3].forEach(id => {
      const toggle = document.getElementById(`valveSwitch${id}`);
      if (toggle) {
        toggle.addEventListener('change', (e) => {
          this.setValveState(id, e.target.checked, 'MANUAL_WEB_PANEL');
        });
      }
    });
  },

  bindAutoToggle() {
    const autoSw = document.getElementById('autoIrrigationSwitch');
    if (autoSw) {
      autoSw.addEventListener('change', (e) => {
        this.autoModeEnabled = e.target.checked;
        const statusTag = document.getElementById('autoStatusTag');
        if (statusTag) {
          const t = (k, fb) => (window.I18N ? I18N.t(k) : fb);
          statusTag.textContent = this.autoModeEnabled
            ? `ACTIVE (Threshold ${this.thresholdMoisture}%)`
            : t('irr_paused', 'PAUSED (Manual Only)');
          statusTag.style.color = this.autoModeEnabled ? '#10b981' : '#f59e0b';
        }
        App.toast(`Automated Irrigation System ${this.autoModeEnabled ? 'Armed' : 'Paused'}.`);
      });
    }
  },

  setValveState(id, state, reason = 'MANUAL') {
    const valve = this.valves[id];
    if (!valve) return;

    valve.active = state;
    const card = document.getElementById(`valveCard${id}`);
    const toggle = document.getElementById(`valveSwitch${id}`);
    const statusText = document.getElementById(`valveStatus${id}`);

    if (toggle) toggle.checked = state;
    if (card) card.classList.toggle('active', state);
    if (state && (String(reason).startsWith('AI_AUTO') || !window.App || App.activeTab !== 'tab-irrigation')) {
      this.unseenAlerts = (this.unseenAlerts || 0) + 1;
    }
    this.updateIrrigationBadge();

    if (state) {
      const t = (k, fb) => (window.I18N ? I18N.t(k) : fb);
      if (statusText) statusText.innerHTML = `<span style="color:#3b82f6; font-weight:700;">${t('v_irrigating', '● IRRIGATING (Flow: 45 L/min)')}</span>`;
      App.toast(`${valve.name} Valve OPENED [${reason}].`, "info");

      // Start water timer + auto-shutoff countdown
      valve.remainingSec = (valve.autoOffMins || 30) * 60;
      this.updateCountdownUI(id);
      if (!valve.timer) {
        valve.timer = setInterval(() => {
          valve.seconds++;
          valve.litersToday += 0.75; // 45L / 60s
          const flowEl = document.getElementById(`valveLiters${id}`);
          if (flowEl) flowEl.textContent = `${Math.round(valve.litersToday)} L`;
          this.updateZoneMoisture(window.IoTMonitor?.currentTelemetry?.soil_moisture ?? 33.4);

          if (valve.remainingSec > 0) {
            valve.remainingSec--;
            this.updateCountdownUI(id);
            if (valve.remainingSec <= 0) {
              this.setValveState(id, false, 'AUTO_TIMER_EXPIRED');
              App.toast(`⏱️ ${valve.name} auto-shutoff timer completed — valve closed to save water.`, 'success');
            }
          }
        }, 1000);
      }

      // Notify Python backend if available
      if (App.isBackendLive) {
        fetch(`${App.apiBase}/api/irrigation/control`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ zone_id: valve.name, valve_id: id, state: "ON", duration_seconds: 300, trigger_reason: reason })
        }).catch(() => {});
      }
    } else {
      const t = (k, fb) => (window.I18N ? I18N.t(k) : fb);
      if (statusText) statusText.innerHTML = `<span style="color:var(--text-muted);">${t('v_standby', '● STANDBY (Closed)')}</span>`;
      if (valve.timer) {
        clearInterval(valve.timer);
        valve.timer = null;
      }
      valve.remainingSec = 0;
      this.updateCountdownUI(id);
      App.toast(`${valve.name} Valve CLOSED.`, "info");

      if (App.isBackendLive) {
        fetch(`${App.apiBase}/api/irrigation/control`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ zone_id: valve.name, valve_id: id, state: "OFF", duration_seconds: 0, trigger_reason: reason })
        }).catch(() => {});
      }
    }
  },

  startAutoCheckInterval() {
    setInterval(() => {
      if (!this.autoModeEnabled || this.rainSkipActive) return;
      const currentMoisture = window.IoTMonitor ? window.IoTMonitor.currentTelemetry.soil_moisture : 35.0;

      // If soil moisture drops below threshold and valve is not currently active
      if (currentMoisture < this.thresholdMoisture && !this.valves[1].active) {
        this.setValveState(1, true, 'AI_AUTO_THRESHOLD_CRITICAL');
        App.toast(`🚨 AI Smart Trigger: Soil moisture dropped to ${currentMoisture}%. Zone 1 Valve activated.`, "warning");

        // Automatically shut off after 20 seconds for demo safety
        setTimeout(() => {
          if (this.valves[1].active) {
            this.setValveState(1, false, 'AI_AUTO_COMPLETED');
            if (window.IoTMonitor) {
              window.IoTMonitor.currentTelemetry.soil_moisture = 52.0; // Restored
              window.IoTMonitor.updateGauges(window.IoTMonitor.currentTelemetry);
            }
          }
        }, 20000);
      }
    }, 7000);
  },

  renderWeatherForecast() {
    const days = [
      { day: "Today", temp: "31°C", cond: "Sunny / Dry", rain: "5%", et0: "4.8mm", icon: "☀️" },
      { day: "Tomorrow", temp: "29°C", cond: "Partly Cloudy", rain: "20%", et0: "4.2mm", icon: "⛅" },
      { day: "Thursday", temp: "26°C", cond: "Light Showers", rain: "65%", et0: "2.6mm", icon: "🌦️" },
      { day: "Friday", temp: "27°C", cond: "Scattered Rain", rain: "75%", et0: "2.1mm", icon: "🌧️" },
      { day: "Saturday", temp: "30°C", cond: "Clear Sky", rain: "10%", et0: "4.9mm", icon: "☀️" }
    ];

    const wrap = document.getElementById('weatherForecastGrid');
    if (!wrap) return;

    wrap.innerHTML = days.map(d => `
      <div style="background:var(--bg-surface); border:1px solid var(--border-color); border-radius:8px; padding:0.85rem; text-align:center;">
        <div style="font-size:0.78rem; font-weight:600; color:var(--text-secondary); margin-bottom:0.25rem;">${d.day}</div>
        <div style="font-size:1.6rem; margin-bottom:0.25rem;">${d.icon}</div>
        <div style="font-size:1rem; font-weight:700;">${d.temp}</div>
        <div style="font-size:0.72rem; color:var(--text-muted);">${d.cond}</div>
        <div style="margin-top:0.4rem; padding-top:0.4rem; border-top:1px solid var(--border-color); font-size:0.7rem; color:#3b82f6;">
          Rain: ${d.rain} · ET₀: ${d.et0}
        </div>
      </div>
    `).join('');
  }
};

window.IrrigationCtrl = IrrigationCtrl;
document.addEventListener('DOMContentLoaded', () => IrrigationCtrl.init());

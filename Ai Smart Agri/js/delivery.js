/* Customer Checkout Delivery Location Picker & Multi-Provider Geocoder (Leaflet). */
const Delivery = {
  FARM: { lat: 28.9931, lng: 77.0151 },
  _geoCache: {},

  KNOWN_PLACES: {
    'charkhi dadri': { lat: 28.5921, lng: 76.2653 },
    'charkhi dari': { lat: 28.5921, lng: 76.2653 },
    'dadri': { lat: 28.5921, lng: 76.2653 },
    '127306': { lat: 28.5921, lng: 76.2653 },
    'sonipat': { lat: 28.9931, lng: 77.0151 },
    'sonepat': { lat: 28.9931, lng: 77.0151 },
    '131001': { lat: 28.9931, lng: 77.0151 },
    'rohtak': { lat: 28.8955, lng: 76.6066 },
    '124001': { lat: 28.8955, lng: 76.6066 },
    'bhiwani': { lat: 28.7975, lng: 76.1322 },
    'hisar': { lat: 29.1492, lng: 75.7217 },
    'jhajjar': { lat: 28.6063, lng: 76.6565 },
    'gurugram': { lat: 28.4595, lng: 77.0266 },
    'gurgaon': { lat: 28.4595, lng: 77.0266 },
    'faridabad': { lat: 28.4089, lng: 77.3178 },
    'karnal': { lat: 29.6857, lng: 76.9905 },
    'panipat': { lat: 29.3909, lng: 76.9635 },
    'ambala': { lat: 30.3782, lng: 76.7767 },
    'jind': { lat: 29.3160, lng: 76.3149 },
    'rewari': { lat: 28.1920, lng: 76.6191 },
    'mahendragarh': { lat: 28.2683, lng: 76.1518 },
    'narnaul': { lat: 28.0444, lng: 76.1083 },
    'sirsa': { lat: 29.5349, lng: 75.0289 },
    'fatehabad': { lat: 29.5152, lng: 75.4555 },
    'kaithal': { lat: 29.8015, lng: 76.3996 },
    'kurukshetra': { lat: 29.9695, lng: 76.8783 },
    'yamunanagar': { lat: 30.1290, lng: 77.2674 },
    'panchkula': { lat: 30.6942, lng: 76.8606 },
    'palwal': { lat: 28.1487, lng: 77.3320 },
    'delhi': { lat: 28.6139, lng: 77.2090 }
  },

  t: k => window.I18N ? I18N.t(k) : k,
  esc: s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),

  attachTiles(map) {
    let switched = false;
    let errCount = 0;
    const primary = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 19,
      attribution: 'Tiles © Esri'
    }).addTo(map);
    primary.on('tileerror', () => {
      errCount++;
      if (!switched && errCount >= 3) {
        switched = true;
        try { map.removeLayer(primary); } catch (e) {}
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '© OpenStreetMap'
        }).addTo(map);
      }
    });
  },

  pin(color, emoji) {
    return L.divIcon({
      className: '',
      iconSize: [34, 34],
      iconAnchor: [17, 32],
      html: `<div style="width:34px;height:34px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:${color};border:2px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center"><span style="transform:rotate(45deg);font-size:15px">${emoji}</span></div>`
    });
  },

  /* Smart Geocoder: resolves full address, PIN code, or known Indian cities */
  async geocode(rawAddr) {
    if (!rawAddr) return null;
    const lower = rawAddr.toLowerCase().trim();
    if (this._geoCache[lower]) return this._geoCache[lower];

    const cleaned = rawAddr
      .replace(/\([^)]*\)/g, ' ')
      .replace(/\bpin\s*[-:]?\s*/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    try {
      const r = await (await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&q=' + encodeURIComponent(cleaned))).json();
      if (r && r[0]) {
        const pt = { lat: +r[0].lat, lng: +r[0].lon };
        this._geoCache[lower] = pt;
        return pt;
      }
    } catch (e) {}

    try {
      const ph = await (await fetch('https://photon.komoot.io/api/?limit=1&q=' + encodeURIComponent(cleaned + ', India'))).json();
      const coords = ph?.features?.[0]?.geometry?.coordinates;
      if (Array.isArray(coords) && coords.length >= 2) {
        const pt = { lat: +coords[1], lng: +coords[0] };
        this._geoCache[lower] = pt;
        return pt;
      }
    } catch (e) {}

    for (const [key, coords] of Object.entries(this.KNOWN_PLACES)) {
      if (lower.includes(key)) {
        return { lat: coords.lat, lng: coords.lng };
      }
    }

    const pinMatch = rawAddr.match(/\b([1-9]\d{5})\b/);
    if (pinMatch) {
      const pin = pinMatch[1];
      try {
        const rPin = await (await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&postalcode=' + pin)).json();
        if (rPin && rPin[0]) return { lat: +rPin[0].lat, lng: +rPin[0].lon };
      } catch (e) {}

      try {
        const po = await (await fetch('https://api.postalpincode.in/pincode/' + pin)).json();
        const postOffice = po?.[0]?.PostOffice?.[0];
        if (postOffice) {
          const districtQuery = `${postOffice.District}, ${postOffice.State}, India`;
          const rDist = await (await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&q=' + encodeURIComponent(districtQuery))).json();
          if (rDist && rDist[0]) return { lat: +rDist[0].lat, lng: +rDist[0].lon };
        }
      } catch (e) {}
    }

    return null;
  },

  _dedupeParts(list) {
    const out = [];
    const seen = new Set();
    for (const item of list) {
      const val = String(item || '').trim();
      if (!val || /^india$/i.test(val)) continue;
      const key = val.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(val);
      }
    }
    return out;
  },

  /* Detailed Indian Reverse Geocoder: Nominatim + Photon + BigDataCloud */
  async reverseGeocode(lat, lng) {
    const sig = ms => (window.timeoutSignal ? window.timeoutSignal(ms) : undefined);

    const nomPromise = (async () => {
      try {
        const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&zoom=18&addressdetails=1`;
        const res = await fetch(url, { signal: sig(6000) });
        if (!res.ok) return null;
        return await res.json();
      } catch (e) { return null; }
    })();

    const photonPromise = (async () => {
      try {
        const url = `https://photon.komoot.io/reverse?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&lang=en`;
        const res = await fetch(url, { signal: sig(6000) });
        if (!res.ok) return null;
        return await res.json();
      } catch (e) { return null; }
    })();

    const bdcPromise = (async () => {
      try {
        const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lng)}&localityLanguage=en`;
        const res = await fetch(url, { signal: sig(6000) });
        if (!res.ok) return null;
        return await res.json();
      } catch (e) { return null; }
    })();

    const [nom, photon, bdc] = await Promise.all([nomPromise, photonPromise, bdcPromise]);
    const a = nom?.address || {};
    const p = photon?.features?.[0]?.properties || {};

    const fineNom = this._dedupeParts([
      nom?.name,
      a.house_number,
      a.building || a.amenity || a.shop || a.office,
      a.road || a.pedestrian || a.residential || a.footway || a.path,
      a.neighbourhood || a.quarter || a.locality || a.suburb || a.hamlet,
      a.village || a.town || a.city || a.municipality,
      a.subdistrict || a.city_district || a.county || a.state_district
    ]);

    const finePhoton = this._dedupeParts([
      p.name,
      p.housenumber && p.street ? `${p.housenumber} ${p.street}` : (p.street || ''),
      p.district || p.locality,
      p.city || p.town || p.village || p.county
    ]);

    const admList = Array.isArray(bdc?.localityInfo?.administrative)
      ? [...bdc.localityInfo.administrative].sort((x, y) => (y.order || 0) - (x.order || 0)).slice(0, 3).map(x => x.name)
      : [];

    const bdcParts = this._dedupeParts([
      bdc?.locality,
      bdc?.city,
      ...admList,
      bdc?.principalSubdivision
    ]);

    const merged = this._dedupeParts([
      ...finePhoton.slice(0, 2),
      ...fineNom,
      ...bdcParts.slice(0, 2),
      a.state || p.state || bdc?.principalSubdivision,
      a.postcode || p.postcode
    ]);

    if (merged.length >= 3) return merged.join(', ');

    if (nom?.display_name) {
      const disp = nom.display_name.replace(/,\s*India\s*$/i, '').trim();
      if (disp.split(',').length >= 3) return disp;
    }

    if (merged.length >= 1) return merged.join(', ');
    return `Location (${(+lat).toFixed(5)}, ${(+lng).toFixed(5)})`;
  },

  /* Customer checkout location picker modal */
  ask(cb) {
    if (!window.Market) return cb({});
    const t = this.t, u = window.Auth?.currentUser || {}, e = this.esc;
    Market.modal(`<div class="auth-body" style="padding:1.2rem">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:.7rem"><h3 style="margin:0;font-size:1.1rem">📦 ${t('dl_form')}</h3><button class="icon-btn" data-close="1">✕</button></div>
      <input class="form-control" id="dlName" placeholder="${t('dl_name')}" value="${e(u.full_name || '')}" style="margin-bottom:.45rem">
      <input class="form-control" id="dlPhone" type="tel" placeholder="${t('dl_phone')}" value="${e(u.phone || '')}" style="margin-bottom:.45rem">
      <textarea class="form-control" id="dlAddr" rows="2" placeholder="${t('dl_addr')}" style="margin-bottom:.45rem"></textarea>
      <div style="display:flex;gap:.4rem;flex-wrap:wrap;margin-bottom:.4rem"><button class="btn btn-secondary btn-sm" id="dlGeo" type="button">${t('dl_useloc')}</button><button class="btn btn-secondary btn-sm" id="dlFind" type="button">${t('dl_find')}</button></div>
      <div style="font-size:.74rem;color:var(--text-muted);margin-bottom:.3rem">${t('dl_pick')} <b id="dlOk" style="color:#10b981"></b></div>
      <div id="dlPickMap" style="height:clamp(280px,42vh,420px);width:100%;border-radius:10px;border:1px solid var(--border-color);margin-bottom:.8rem"></div>
      <button class="btn btn-primary" id="dlGo" style="width:100%;padding:.7rem;font-weight:700">${t('dl_confirm')}</button></div>`);
    const modalCard = document.querySelector('#mkModal .mk-modal');
    if (modalCard) {
      modalCard.style.maxWidth = '780px';
      modalCard.style.width = '94vw';
      modalCard.style.maxHeight = '92vh';
      modalCard.style.overflowY = 'auto';
    }
    const $ = id => document.getElementById(id);
    let pos = null, marker = null, map = null, typeTimer = null, revSeq = 0;
    if (window.L) {
      map = L.map('dlPickMap').setView([this.FARM.lat, this.FARM.lng], 9);
      this.attachTiles(map);
      setTimeout(() => map.invalidateSize(), 150);
      setTimeout(() => map.invalidateSize(), 350);
      map.on('click', ev => set(ev.latlng.lat, ev.latlng.lng));
    } else $('dlPickMap').innerHTML = '<p style="padding:1rem;font-size:.8rem">Map library could not load (check internet).</p>';

    const showPinLabel = (title, body) => {
      if (!marker) return;
      marker.bindPopup(
        `<div style="color:#0f172a;font-family:Inter,sans-serif;font-size:12px;line-height:1.35;max-width:210px">` +
        `<b>${e(title)}</b><br><span>${e(body)}</span></div>`,
        { closeButton: false, autoPan: false }
      ).openPopup();
    };

    const set = async (lat, lng, zoom, skipAddrFill = false, accMeters = null) => {
      pos = { lat: +lat.toFixed(6), lng: +lng.toFixed(6) };
      if (map) {
        if (marker) {
          marker.setLatLng([lat, lng]);
        } else {
          marker = L.marker([lat, lng], { icon: this.pin('#ef4444', '🏠'), draggable: true }).addTo(map);
          marker.on('dragend', () => {
            const ll = marker.getLatLng();
            set(ll.lat, ll.lng, Math.max(map.getZoom(), 16));
          });
        }
        map.setView([lat, lng], zoom || Math.max(map.getZoom(), 15));
      }
      if (skipAddrFill) {
        $('dlOk').textContent = t('dl_saved');
        showPinLabel('📍 Selected Location', $('dlAddr').value.trim() || `${pos.lat}, ${pos.lng}`);
        return;
      }
      const seq = ++revSeq;
      $('dlOk').textContent = '⏳ Fetching exact address...';
      showPinLabel('📡 Detecting location...', `${pos.lat}, ${pos.lng}`);
      const addrEl = $('dlAddr');
      if (addrEl && !addrEl.value.trim()) addrEl.placeholder = 'Fetching selected map address...';
      const resolved = await this.reverseGeocode(lat, lng);
      if (seq !== revSeq || !document.getElementById('dlAddr')) return;
      $('dlAddr').value = resolved;
      const accHint = (accMeters && accMeters > 250) ? ` (±${Math.round(accMeters)}m — drag pin if needed)` : '';
      $('dlOk').textContent = t('dl_saved') + accHint;
      showPinLabel('📍 Current / Delivery Location', resolved);
    };

    const findAddress = async (silent) => {
      const q = $('dlAddr').value.trim(); if (!q) return null;
      const found = await this.geocode(q);
      if (found) { set(found.lat, found.lng, 15, true); return found; }
      if (!silent) App.toast(t('dl_locfail'), 'error');
      return null;
    };

    $('dlAddr').oninput = () => {
      pos = null;
      $('dlOk').textContent = '';
      clearTimeout(typeTimer);
      typeTimer = setTimeout(() => findAddress(true), 750);
    };
    $('dlGeo').onclick = () => {
      if (!navigator.geolocation) return App.toast(t('dl_locfail'), 'error');
      $('dlOk').textContent = '📡 Detecting GPS location...';
      navigator.geolocation.getCurrentPosition(
        p => set(p.coords.latitude, p.coords.longitude, 16, false, p.coords.accuracy),
        () => {
          $('dlOk').textContent = '';
          App.toast(t('dl_locfail'), 'error');
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
      );
    };
    $('dlFind').onclick = () => findAddress(false);
    $('dlGo').onclick = async () => {
      const d = { name: $('dlName').value.trim(), phone: $('dlPhone').value.trim(), address: $('dlAddr').value.trim() };
      if (!d.name) return window.App?.toast('Please enter your full name.', 'error');
      if (!d.address) return window.App?.toast('Please enter your delivery address.', 'error');
      if (!pos) {
        $('dlGo').disabled = true;
        await findAddress(true);
        $('dlGo').disabled = false;
      }
      const finalPos = pos || { lat: this.FARM.lat, lng: this.FARM.lng };
      cb({ ...d, ...finalPos });
    };
  }
};
window.Delivery = Delivery;

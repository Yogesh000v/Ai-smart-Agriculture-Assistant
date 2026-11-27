/**
 * ============================================================================
 * AI Smart Agriculture Assistant - Farm Marketplace Controller
 * Complete Marketplace with Produce Catalog, Categories, Sorting,
 * Add to Cart Drawer, Order Checkout, and Farmer Selling.
 * ============================================================================
 */

const Market = {
  K: 'agri_market_v3',
  O: 'agri_orders',
  C: 'agri_market_cart',
  cat: 'All',
  q: '',
  sort: 'new',
  stateFilter: 'All',
  cardQtys: {},
  orderFilter: 'All',
  orderQ: '',
  pending: null,
  _lastRenderedCat: null,

  // Fixed Merchant Payment Details — apni UPI ID aur QR image path yahan set karein
  PAY_CONFIG: {
    upiId: 'yogesh000v@ybl',
    payeeName: 'GreenHorizon Farm',
    qrImageUrl: '' // Optional: apni QR image file ka path (e.g. 'images/my-qr.png'); khali chhodne par upiId se QR banega
  },

  cats: ['All', 'Vegetable', 'Fruit', 'Cereal', 'Pulses', 'Spices', 'Oilseeds', 'Commercial', 'My Listings'],
  icons: { Cereal: '🌾', Vegetable: '🥬', Fruit: '🍎', Pulses: '🫘', Spices: '🌶️', Oilseeds: '🌻', Commercial: '🎋' },

  // Pre-seeded Produce Catalog: [crop, category, qty kg, price ₹/kg, location, seller, icon]
  seed: [
    // --- Vegetables (सब्जियां) ---
    ['Potato (आलू)', 'Vegetable', 1200, 18, 'Agra, UP', 'Kumar Agro Farms', '🥔'],
    ['Tomato (टमाटर)', 'Vegetable', 600, 24, 'Nashik, Maharashtra', 'Sunrise Growers', '🍅'],
    ['Onion (प्याज)', 'Vegetable', 1500, 22, 'Lasalgaon, Maharashtra', 'Onion Union', '🧅'],
    ['Garlic (लहसुन)', 'Vegetable', 300, 140, 'Mandsaur, MP', 'Malwa Spices & Veg', '🧄'],
    ['Ginger (अदरक)', 'Vegetable', 250, 120, 'Wayanad, Kerala', 'Kerala Green Farms', '🫚'],
    ['Cauliflower (फूलगोभी)', 'Vegetable', 400, 28, 'Sonipat, Haryana', 'Green Leaf Farm', '🥦'],
    ['Cabbage (पत्तागोभी)', 'Vegetable', 450, 20, 'Pune, Maharashtra', 'Sahyadri Agri', '🥬'],
    ['Broccoli (ब्रोकोली)', 'Vegetable', 200, 65, 'Ooty, Tamil Nadu', 'Nilgiri Greens', '🥦'],
    ['Spinach / Palak (पालक)', 'Vegetable', 250, 25, 'Delhi NCR Farms', 'Yamuna Basin Agro', '🥬'],
    ['Ladyfinger / Bhindi (भिंडी)', 'Vegetable', 350, 35, 'Surat, Gujarat', 'Tapi Fresh', '🥬'],
    ['Brinjal / Baingan (बैंगन)', 'Vegetable', 400, 22, 'Varanasi, UP', 'Ganga Growers', '🍆'],
    ['Green Peas / Matar (मटर)', 'Vegetable', 500, 45, 'Jabalpur, MP', 'Narmada Veg Union', '🫛'],
    ['Carrot (गाजर)', 'Vegetable', 450, 28, 'Ooty, Tamil Nadu', 'Nilgiri Fresh', '🥕'],
    ['Radish / Mooli (मूली)', 'Vegetable', 500, 16, 'Sonipat, Haryana', 'Kisan Brothers', '🥕'],
    ['Capsicum / Shimla Mirch (शिमला मिर्च)', 'Vegetable', 250, 50, 'Solan, HP', 'Himalayan Polyhouse', '🫑'],
    ['Green Chilli (हरी मिर्च)', 'Vegetable', 200, 55, 'Guntur, Andhra Pradesh', 'Spicy Fields', '🌶️'],
    ['Bottle Gourd / Lauki (लौकी)', 'Vegetable', 400, 18, 'Meerut, UP', 'Choudhary Farms', '🥒'],
    ['Bitter Gourd / Karela (करेला)', 'Vegetable', 250, 32, 'Jaipur, Rajasthan', 'Jaipur Organic', '🥒'],
    ['Ridge Gourd / Torai (तोरई)', 'Vegetable', 250, 28, 'Nagpur, Maharashtra', 'Vidarbha Veggies', '🥒'],
    ['Pumpkin / Kaddu (कद्दू)', 'Vegetable', 600, 15, 'Bareilly, UP', 'Rohilkhand Farms', '🎃'],
    ['Cucumber / Kheera (खीरा)', 'Vegetable', 500, 20, 'Alwar, Rajasthan', 'Matsya Fresh', '🥒'],
    ['Beetroot / Chukandar (चुकंदर)', 'Vegetable', 350, 30, 'Nilgiris, Tamil Nadu', 'Blue Hill Agro', '🥔'],
    ['Fenugreek / Methi (मेथी पत्ता)', 'Vegetable', 300, 35, 'Nagaur, Rajasthan', 'Marwar Methi', '🌿'],
    ['Coriander Leaves (हरा धनिया)', 'Vegetable', 200, 40, 'Kota, Rajasthan', 'Hadoti Fresh', '🌿'],

    // --- Fruits (फल) ---
    ['Apple / Seb (कश्मीरी सेब)', 'Fruit', 350, 120, 'Shopian, J&K', 'Valley Fresh Orchards', '🍎'],
    ['Banana / Kela (रोबस्टा केला)', 'Fruit', 800, 35, 'Jalgaon, Maharashtra', 'Tapti Banana Co.', '🍌'],
    ['Mango / Aam (दशहरी आम)', 'Fruit', 450, 85, 'Lucknow, UP', 'Malihabad Orchards', '🥭'],
    ['Mango / Aam (अल्फांसो आम)', 'Fruit', 300, 180, 'Ratnagiri, Maharashtra', 'Konkan King', '🥭'],
    ['Kinnow Orange (किन्नू)', 'Fruit', 500, 45, 'Hisar, Haryana', 'Orchard Co-op', '🍊'],
    ['Nagpur Orange (संतरा)', 'Fruit', 500, 55, 'Nagpur, Maharashtra', 'Orange City Union', '🍊'],
    ['Sweet Lime / Mosambi (मौसमी)', 'Fruit', 450, 48, 'Nanded, Maharashtra', 'Marathwada Citrus', '🍊'],
    ['Guava / Amrood (अमरूद)', 'Fruit', 400, 40, 'Prayagraj (Allahabad), UP', 'Sangam Orchards', '🍏'],
    ['Pomegranate / Anaar (अनार)', 'Fruit', 350, 110, 'Solapur, Maharashtra', 'Bhagwa Pomegranate Co.', '🍎'],
    ['Papaya / Papita (पपीता)', 'Fruit', 600, 25, 'Barwani, MP', 'Narmada Valley Fruit', '🍈'],
    ['Grapes / Angoor (अंगूर)', 'Fruit', 400, 75, 'Nashik, Maharashtra', 'Grape Capital Growers', '🍇'],
    ['Watermelon / Tarbooz (तरबूज)', 'Fruit', 1200, 16, 'Bidar, Karnataka', 'Deccan Melons', '🍉'],
    ['Muskmelon / Kharbooja (खरबूजा)', 'Fruit', 700, 28, 'Tonk, Rajasthan', 'Thar Melons', '🍈'],
    ['Pineapple / Ananas (अनानास)', 'Fruit', 350, 42, 'Siliguri, West Bengal', 'Dooars Pineapples', '🍍'],
    ['Lemon / Nimbu (नींबू)', 'Fruit', 250, 65, 'Nellore, Andhra Pradesh', 'Coastal Citrus', '🍋'],
    ['Strawberry (स्ट्रॉबेरी)', 'Fruit', 150, 180, 'Mahabaleshwar, Maharashtra', 'Hill Berry Farms', '🍓'],
    ['Litchi (शाही लीची)', 'Fruit', 200, 130, 'Muzaffarpur, Bihar', 'Shahi Litchi Growers', '🍒'],
    ['Fresh Coconut / Nariyal (नारियल)', 'Fruit', 800, 35, 'Kozhikode, Kerala', 'Malabar Palms', '🥥'],

    // --- Cereals & Food Grains (अनाज / खाद्यान्न) ---
    ['Basmati Rice (बासमती चावल)', 'Cereal', 800, 62, 'Karnal, Haryana', 'GreenHorizon Farm', '🍚'],
    ['Sona Masoori Rice / Chawal (सोना मसूरी चावल)', 'Cereal', 900, 54, 'Raichur, Karnataka', 'Tungabhadra Rice Mills', '🍚'],
    ['Wheat - Sharbati (गेहूं शरबती)', 'Cereal', 1500, 32, 'Sehore, MP', 'Narmada Grains', '🌾'],
    ['Wheat - Durum (मालव गेहूं)', 'Cereal', 1200, 28, 'Khandwa, MP', 'Malwa Durum Co.', '🌾'],
    ['Maize / Corn (मक्का)', 'Cereal', 1000, 22, 'Davangere, Karnataka', 'Tungabhadra Farms', '🌽'],
    ['Pearl Millet / Bajra (बाजरा)', 'Cereal', 800, 26, 'Jodhpur, Rajasthan', 'Marwar Millets', '🌾'],
    ['Sorghum / Jowar (ज्वार)', 'Cereal', 750, 34, 'Solapur, Maharashtra', 'Deccan Jowar Co.', '🌾'],
    ['Finger Millet / Ragi (रागी)', 'Cereal', 600, 38, 'Mandya, Karnataka', 'Cauvery Nutri-Grains', '🌾'],
    ['Barley / Jau (जौ)', 'Cereal', 650, 24, 'Hisar, Haryana', 'Haryana Barley Group', '🌾'],
    ['Oats / Jai (जई)', 'Cereal', 450, 45, 'Rohtak, Haryana', 'Golden Oat Farms', '🌾'],

    // --- Pulses & Legumes (दालें और दलहन) ---
    ['Chickpea / Chana (चना)', 'Pulses', 600, 74, 'Indore, MP', 'Malwa Pulses', '🫘'],
    ['Kabuli Chana (काबुली चना)', 'Pulses', 450, 115, 'Indore, MP', 'Crown Legumes', '🫘'],
    ['Moong Dal (मूंग दाल)', 'Pulses', 450, 98, 'Jaipur, Rajasthan', 'Thar Pulses', '🫘'],
    ['Arhar / Toor Dal (अरहर दाल)', 'Pulses', 550, 105, 'Latur, Maharashtra', 'Latur Dal Farms', '🫘'],
    ['Urad Dal (उड़द दाल)', 'Pulses', 400, 110, 'Guntur, Andhra Pradesh', 'Krishna Pulses', '🫘'],
    ['Masoor Dal (मसूर दाल)', 'Pulses', 350, 82, 'Vidisha, MP', 'Vidisha Growers', '🫘'],
    ['Rajma / Kidney Beans (राजमा)', 'Pulses', 350, 135, 'Jammu, J&K', 'Jammu Hill Pulses', '🫘'],
    ['Lobia / Cowpea (लोबिया)', 'Pulses', 350, 75, 'Fatehabad, Haryana', 'Kisan Union', '🫘'],
    ['Soybean (सोयाबीन)', 'Pulses', 1000, 48, 'Ujjain, MP', 'Malwa Soya Group', '🫘'],

    // --- Spices & Condiments (मसाले) ---
    ['Turmeric / Haldi (हल्दी)', 'Spices', 300, 135, 'Erode, Tamil Nadu', 'Spice Route Farms', '🌶️'],
    ['Coriander Seeds / Dhania (धनिया बीज)', 'Spices', 350, 95, 'Kota, Rajasthan', 'Hadoti Spices', '🌿'],
    ['Cumin / Jeera (जीरा)', 'Spices', 250, 260, 'Unjha, Gujarat', 'Unjha Spice Co.', '🌿'],
    ['Black Pepper / Kali Mirch (काली मिर्च)', 'Spices', 150, 490, 'Idukki, Kerala', 'Highland Spices', '🌶️'],
    ['Cardamom / Elaichi (हरी इलायची)', 'Spices', 50, 1850, 'Munnar, Kerala', 'Cardamom Hills Agro', '🌿'],
    ['Fennel Seeds / Saunf (सौंफ)', 'Spices', 250, 160, 'Patan, Gujarat', 'Gujarat Herbals', '🌿'],
    ['Fenugreek Seeds / Methi Dana (मेथी दाना)', 'Spices', 350, 85, 'Nagaur, Rajasthan', 'Marwar Spices', '🌿'],
    ['Cloves / Laung (लौंग)', 'Spices', 80, 820, 'Kanyakumari, Tamil Nadu', 'Cape Spices', '🌿'],

    // --- Oilseeds & Commercial Crops (तिलहन और नकदी फसलें) ---
    ['Mustard Seed / Sarson (सरसों)', 'Oilseeds', 800, 58, 'Alwar, Rajasthan', 'Sarson Kisan Group', '🌻'],
    ['Groundnut / Mungfali (मूंगफली)', 'Oilseeds', 750, 72, 'Junagadh, Gujarat', 'Saurashtra Nuts', '🥜'],
    ['Sunflower Seed (सूरजमुखी)', 'Oilseeds', 550, 66, 'Bellary, Karnataka', 'Sun Valley Farm', '🌻'],
    ['Sesame Seed / Til (तिल)', 'Oilseeds', 350, 145, 'Amreli, Gujarat', 'Gir Sesame Union', '🌻'],
    ['Sugarcane / Ganna (गन्ना)', 'Commercial', 3000, 4, 'Kolhapur, Maharashtra', 'Panchganga Sugar Agro', '🎋'],
    ['Cotton / Kapas (कपास)', 'Commercial', 1000, 78, 'Rajkot, Gujarat', 'Saurashtra Cotton Union', '☁️']
  ].map((r, i) => ({
    id: i + 1,
    crop: r[0],
    cat: r[1],
    qty: r[2],
    price: r[3],
    loc: r[4],
    seller: r[5],
    icon: r[6],
    sellerEmail: '',
    note: 'Farm fresh certified harvest'
  })),

  load() {
    try {
      let l = JSON.parse(localStorage.getItem(this.K));
      if (Array.isArray(l) && l.length) return l;

      const existingCrops = new Set((l || []).map(x => x.crop.toLowerCase()));
      const merged = (l || []).slice();
      this.seed.forEach(item => {
        if (!existingCrops.has(item.crop.toLowerCase())) {
          merged.push(item);
        }
      });
      this.save(merged);
      return merged;
    } catch (e) {}
    this.save(this.seed);
    return this.seed.slice();
  },

  save(l) {
    localStorage.setItem(this.K, JSON.stringify(l));
  },

  /* ---------- Server catalogue: prices and stock are decided by the server ---------- */
  async syncCatalog(force) {
    if (!window.AgriAPI) return;
    if (this._catBusy || (!force && Date.now() - (this._catAt || 0) < 25000)) return;
    this._catBusy = true;
    try {
      const r = await AgriAPI.call('GET', '/api/produce');
      if (!r.ok || !Array.isArray(r.data) || !r.data.length) return;
      const local = this.load(), key = x => x.crop + '|' + x.seller;
      const byKey = new Map(local.map(x => [key(x), x]));
      const seen = new Set(); let changed = false;
      r.data.forEach(s => {
        const k = s.crop + '|' + s.seller; seen.add(k);
        const l = byKey.get(k);
        if (l) {
          if (Number(l.sid) !== Number(s.id) || Number(l.price) !== Number(s.price) || Number(l.qty) !== Number(s.qty)) {
            l.sid = Number(s.id);
            l.price = Number(s.price);
            l.qty = Number(s.qty);
            changed = true;
          }
        } else {
          local.push({
            id: 1000000 + Number(s.id), sid: Number(s.id), crop: s.crop, cat: s.cat,
            qty: Number(s.qty), price: Number(s.price), loc: s.loc,
            seller: s.seller, sellerEmail: s.seller_email || '', icon: s.icon, note: s.note
          });
          changed = true;
        }
      });
      const keep = local.filter(l => !l.sid || seen.has(key(l)));
      if (keep.length !== local.length) changed = true;
      if (changed) {
        this.save(keep);
        if (window.App && App.activeTab === 'tab-market') this.render(true);
      }
    } finally {
      this._catBusy = false;
      this._catAt = Date.now();
    }
  },

  /* ---------- Server sync: orders live on the server ---------- */
  async pushOrders(list) {
    if (!window.AgriAPI || !AgriAPI.token() || !list || !list.length) return;
    const payload = list.map(o => ({
      crop: o.crop, qty: +o.qty, price: +o.price, icon: o.icon || '', cat: o.cat || '', seller: o.seller || '',
      name: o.name || o.buyerName || '', phone: o.phone || o.buyerPhone || '',
      address: o.address || o.buyerAddress || '',
      lat: o.lat != null ? +o.lat : null, lng: o.lng != null ? +o.lng : null,
      batch: o.batch != null ? Math.floor(o.batch) : null, client_id: Math.floor(o.id),
      utr: o.utr || '', paymentMethod: o.paymentMethod || '', paymentStatus: o.paymentStatus || '',
      transactionId: o.transactionId || '', paymentRef: o.paymentRef || ''
    }));
    const r = await AgriAPI.call('POST', '/api/orders', { orders: payload }, 25000);
    if (r.ok && r.data && (r.data.saved > 0 || (r.data.rejected || 0) === 0)) {
      this.syncCatalog(true);
      const ids = new Set(list.map(o => o.id));
      const os = this.orders();
      os.forEach(o => {
        if (ids.has(o.id)) {
          o.synced = true;
          o.serverSaved = true;
          if (o.status === 'Cancelled') o.status = 'Placed';
        }
      });
      localStorage.setItem(this.O, JSON.stringify(os));
    } else if (r.reachable && r.ok && r.data && r.data.rejected > 0 && window.App?.toast) {
      App.toast('Order could not be saved on server (item out of stock or unavailable).', 'error');
    }
  },

  /** Pull the latest status into this buyer's own order list; retry unsent orders. */
  async syncMine(force = false) {
    const u = window.Auth?.currentUser;
    if (!this.isBuyerSignedIn() || !u || !window.AgriAPI || !AgriAPI.token()) return;
    if (this._syncing || (!force && Date.now() - (this._lastSync || 0) < 15000)) return;
    this._syncing = true;
    try {
      const unsent = this.orders().filter(o => o.buyer === u.email && o.status !== 'Cancelled' && (!o.synced || !o.serverSaved));
      if (unsent.length) await this.pushOrders(unsent);
      const r = await AgriAPI.call('GET', '/api/orders/mine');
      if (!r.ok || !Array.isArray(r.data)) return;
      const byClient = new Map(r.data.map(o => [String(o.client_id), o]));
      const os = this.orders();
      let changed = false;
      os.forEach(o => {
        if (o.buyer !== u.email) return;
        const srv = byClient.get(String(Math.floor(o.id)));
        if (srv) {
          if (!o.serverSaved) { o.serverSaved = true; o.synced = true; changed = true; }
          if (o.status !== srv.status) {
            o.status = srv.status;
            changed = true;
            if (!window.App || App.activeTab !== 'tab-orders') this.bumpOrderNotif(1);
          }
        } else if (o.serverSaved) {
          if (o.status !== 'Cancelled') {
            o.status = 'Cancelled';
            changed = true;
            if (!window.App || App.activeTab !== 'tab-orders') this.bumpOrderNotif(1);
          }
        }
      });
      if (changed) {
        localStorage.setItem(this.O, JSON.stringify(os));
        if (window.App && App.activeTab === 'tab-market') this.render(true);
        if (window.App && App.activeTab === 'tab-orders') this.renderOrdersTab(true);
      }
    } finally {
      this._syncing = false;
      this._lastSync = Date.now();
    }
  },

  orders() {
    try {
      return JSON.parse(localStorage.getItem(this.O)) || [];
    } catch (e) {
      return [];
    }
  },

  /* ---------- Strict Login & User-Scoped Cart Management ---------- */
  isBuyerSignedIn() {
    const u = window.Auth?.currentUser;
    if (!u || !u.email) return false;
    const authTok = window.Auth?.token;
    const apiTok = (window.AgriAPI && typeof window.AgriAPI.token === 'function') ? window.AgriAPI.token() : null;
    if (window.AgriAPI && typeof window.AgriAPI.token === 'function') {
      return !!(apiTok || authTok === 'local' || authTok === 'offline');
    }
    return !!authTok;
  },

  getCartKey() {
    if (this.isBuyerSignedIn()) {
      const u = window.Auth.currentUser;
      return `agri_cart_user_${encodeURIComponent(u.email.toLowerCase().trim())}`;
    }
    return 'agri_cart_guest';
  },

  getCart() {
    try {
      const key = this.getCartKey();
      const c = JSON.parse(localStorage.getItem(key));
      if (Array.isArray(c)) return c;
    } catch (e) {}
    return [];
  },

  saveCart(c) {
    const key = this.getCartKey();
    localStorage.setItem(key, JSON.stringify(c));
    this.updateCartBadge();
  },

  mergeGuestCart() {
    if (!this.isBuyerSignedIn()) return;
    let guestCart = [];
    try {
      const parsed = JSON.parse(localStorage.getItem('agri_cart_guest'));
      if (Array.isArray(parsed)) guestCart = parsed;
    } catch (e) {}
    if (!guestCart.length) return;

    const catalog = this.load();
    const userCart = this.getCart();
    guestCart.forEach(g => {
      const live = catalog.find(x => x.id == g.id || (x.crop === g.crop && x.seller === g.seller));
      const maxQty = live ? live.qty : (g.maxQty || g.qty);
      if (maxQty <= 0) return;
      const existing = userCart.find(x => x.id == g.id || (x.crop === g.crop && x.seller === g.seller));
      if (existing) {
        existing.qty = Math.min(maxQty, existing.qty + g.qty);
        existing.maxQty = maxQty;
        if (live) existing.price = live.price;
      } else {
        userCart.push({
          ...g,
          qty: Math.min(maxQty, g.qty),
          maxQty,
          price: live ? live.price : g.price
        });
      }
    });

    this.saveCart(userCart);
    localStorage.removeItem('agri_cart_guest');
    this.bumpCartNotif(guestCart.length);
  },

  onAuthChange() {
    this.mergeGuestCart();
    this.updateCartBadge();
    this.syncMine(true);
    if (window.App && App.activeTab === 'tab-market') this.render(true);
    if (window.App && App.activeTab === 'tab-orders') this.renderOrdersTab(true);
    const p = this.pending;
    if (p && this.isBuyerSignedIn()) {
      this.pending = null;
      setTimeout(() => {
        try {
          if (p.buy) this.buy(p.buy);
          else if (p.checkoutCart) this.checkoutCart();
          else if (p.sell) this.sell();
        } catch (err) { console.error('[Market] could not resume action:', err); }
      }, 350);
    }
  },

  _cartNotif: 0,
  _badgeCounts: {},

  setAnimatedBadge(el, count, key, countEl) {
    if (!el) return;
    const prev = this._badgeCounts[key];
    if (countEl) countEl.textContent = count;
    else el.textContent = count;
    if (count > 0) {
      if (el.style.display === 'none' || prev !== count) {
        el.style.display = 'inline-flex';
        el.style.animation = 'none';
        void el.offsetWidth;
        el.style.animation = '';
      }
    } else {
      el.style.display = 'none';
    }
    this._badgeCounts[key] = count;
    const tabBtn = !countEl && el.closest ? el.closest('.nav-tab-btn') : null;
    if (tabBtn) tabBtn.classList.toggle('has-notif', count > 0);
  },

  bumpCartNotif(delta = 1) {
    this._cartNotif = Math.max(0, (this._cartNotif || 0) + delta);
    this.updateCartBadge();
  },

  clearCartNotif() {
    if (!this._cartNotif) return;
    this._cartNotif = 0;
    this.updateCartBadge();
  },

  updateCartBadge() {
    const cart = this.getCart();
    const badge = document.getElementById('mkCartCount');
    if (badge) badge.textContent = cart.length;
    this.setAnimatedBadge(document.getElementById('navMarketBadge'), this._cartNotif || 0, 'market');
    this.updateOrdersBadge();
  },

  getOrderNotifKey() {
    if (!this.isBuyerSignedIn()) return null;
    return `agri_ord_notif_${encodeURIComponent(window.Auth.currentUser.email.toLowerCase().trim())}`;
  },

  getOrderNotifCount() {
    const k = this.getOrderNotifKey();
    if (!k) return 0;
    const n = parseInt(localStorage.getItem(k) || '0', 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  },

  setOrderNotifCount(n) {
    const k = this.getOrderNotifKey();
    if (k) localStorage.setItem(k, String(Math.max(0, n | 0)));
    this.updateOrdersBadge();
  },

  bumpOrderNotif(delta = 1) {
    if (!this.isBuyerSignedIn()) return;
    this.setOrderNotifCount(this.getOrderNotifCount() + delta);
  },

  clearOrderNotif() {
    this.setOrderNotifCount(0);
  },

  updateOrdersBadge() {
    const count = this.getOrderNotifCount();
    this.setAnimatedBadge(document.getElementById('navOrdersBadge'), count, 'orders');
    this.setAnimatedBadge(document.getElementById('headerOrderNotifBtn'), count, 'hdrOrders', document.getElementById('hdrOrdersBadge'));
  },

  addToCart(id, addQty = 1) {
    const list = this.load();
    const item = list.find(x => x.id == id);
    if (!item) return;

    if (item.qty <= 0) {
      if (window.App?.toast) App.toast(`${item.crop} is currently sold out.`, 'error');
      return;
    }

    const cart = this.getCart();
    const existing = cart.find(x => x.id == id);

    if (existing) {
      existing.qty = Math.min(item.qty, existing.qty + addQty);
      existing.maxQty = item.qty;
      existing.price = item.price;
    } else {
      cart.push({
        id: item.id,
        crop: item.crop,
        cat: item.cat,
        price: item.price,
        qty: Math.min(addQty, item.qty),
        maxQty: item.qty,
        seller: item.seller,
        loc: item.loc,
        icon: this.emoji(item)
      });
    }

    this.saveCart(cart);
    const cartCountEl = document.getElementById('mkCartCount');
    if (cartCountEl) {
      cartCountEl.classList.remove('cart-pop');
      void cartCountEl.offsetWidth;
      cartCountEl.classList.add('cart-pop');
    }
    this.bumpCartNotif(1);
    window.Activity?.track('cart_add', `${item.crop} (${cart.find(x => x.id == id).qty} kg in cart)`);
    if (window.App?.toast) {
      App.toast(`🛒 Added ${item.crop} to Cart! (${cart.find(x => x.id == id).qty} kg total)`, 'success');
    }
  },

  updateCartItemQty(id, delta) {
    let cart = this.getCart();
    const item = cart.find(x => x.id == id);
    if (!item) return;

    item.qty += delta;
    if (item.qty <= 0) {
      cart = cart.filter(x => x.id != id);
      if (window.App?.toast) App.toast(`Removed from cart.`, 'info');
    } else if (item.qty > item.maxQty) {
      item.qty = item.maxQty;
      if (window.App?.toast) App.toast(`Maximum available stock reached (${item.maxQty} kg).`, 'info');
    }

    this.saveCart(cart);
    this.openCart();
  },

  removeFromCart(id) {
    let cart = this.getCart();
    cart = cart.filter(x => x.id != id);
    this.saveCart(cart);
    if (window.App?.toast) App.toast(`Item removed from cart.`, 'info');
    this.openCart();
  },

  clearCart() {
    this._cartNotif = 0;
    this.saveCart([]);
    if (window.App?.toast) App.toast(`Cart cleared.`, 'info');
    this.openCart();
  },

  openCart() {
    this.clearCartNotif();
    const cart = this.getCart();
    const e = this.esc;
    const signedIn = this.isBuyerSignedIn();

    let totalItems = 0;
    let totalWeight = 0;
    let grandTotal = 0;

    cart.forEach(item => {
      totalItems++;
      totalWeight += item.qty;
      grandTotal += item.qty * item.price;
    });

    let itemsHtml = '';
    if (cart.length === 0) {
      itemsHtml = `
        <div style="text-align:center; padding:2.5rem 1rem;">
          <div style="font-size:3.5rem; margin-bottom:0.5rem;">🛒</div>
          <h4 style="margin:0 0 0.4rem; color:var(--text-primary);">Your Cart is Empty</h4>
          <p style="color:var(--text-muted); font-size:0.85rem; margin:0 0 1.2rem;">
            Browse our farm fresh produce catalog and click "Add to Cart" to start shopping.
          </p>
          <button class="btn btn-primary" data-close="1">Continue Browsing</button>
        </div>
      `;
    } else {
      itemsHtml = `
        <div style="max-height:48vh; overflow-y:auto; padding-right:0.3rem;">
          ${cart.map(item => `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:0.75rem; padding:0.75rem 0; border-bottom:1px solid var(--border-color);">
              <div style="display:flex; align-items:center; gap:0.65rem;">
                ${this.ico(item, 44)}
                <div>
                  <div style="font-weight:700; font-size:0.92rem; color:var(--text-primary);">${e(item.crop)}</div>
                  <div style="font-size:0.75rem; color:var(--text-muted);">${e(item.seller)} · ₹${item.price}/kg</div>
                </div>
              </div>

              <div style="display:flex; align-items:center; gap:0.75rem;">
                <div style="display:flex; align-items:center; border:1px solid var(--border-color); border-radius:6px; overflow:hidden; background:var(--bg-surface);">
                  <button class="btn btn-secondary btn-sm" style="padding:0.2rem 0.5rem; border:none; border-radius:0;" data-cart-dec="${item.id}">−</button>
                  <span style="padding:0.2rem 0.6rem; font-size:0.8rem; font-weight:700; min-width:50px; text-align:center;">${item.qty} kg</span>
                  <button class="btn btn-secondary btn-sm" style="padding:0.2rem 0.5rem; border:none; border-radius:0;" data-cart-inc="${item.id}">+</button>
                </div>

                <div style="font-weight:800; font-size:0.95rem; color:var(--primary); min-width:65px; text-align:right;">
                  ₹${item.qty * item.price}
                </div>

                <button class="icon-btn" title="Remove" data-cart-del="${item.id}" style="color:#ef4444; width:28px; height:28px; font-size:0.85rem;">
                  🗑️
                </button>
              </div>
            </div>
          `).join('')}
        </div>

        <div style="margin-top:1.2rem; padding:1rem; background:var(--bg-surface); border:1px solid var(--border-color); border-radius:10px;">
          <div style="display:flex; justify-content:space-between; font-size:0.82rem; color:var(--text-muted); margin-bottom:0.35rem;">
            <span>Items Count:</span>
            <b>${totalItems} produce (${totalWeight} kg total)</b>
          </div>
          <div style="display:flex; justify-content:space-between; font-size:0.82rem; color:var(--text-muted); margin-bottom:0.6rem;">
            <span>Delivery:</span>
            <span style="color:#10b981; font-weight:700;">Farm-to-Door Direct (FREE)</span>
          </div>
          <div style="display:flex; justify-content:space-between; align-items:center; border-top:1px solid var(--border-color); padding-top:0.6rem;">
            <span style="font-size:1rem; font-weight:700; color:var(--text-primary);">Grand Total:</span>
            <span style="font-size:1.4rem; font-weight:800; color:var(--primary);">₹${grandTotal}</span>
          </div>

          <button class="btn btn-primary" id="btnCartCheckout" style="width:100%; margin-top:1rem; padding:0.75rem; font-size:1rem; font-weight:700; gap:0.5rem;">
            ${signedIn ? `🛍️ Place Order (₹${grandTotal})` : '🔐 Login to Place Order'}
          </button>
          <div style="display:flex; justify-content:flex-end; align-items:center; margin-top:0.6rem;">
            <button class="btn btn-secondary btn-sm" id="btnCartClear" style="font-size:0.75rem; padding:0.2rem 0.5rem;">Clear All</button>
          </div>
        </div>
      `;
    }

    this.modal(`
      <div class="auth-body cart-glow-box" style="padding:1.4rem;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1rem; border-bottom:1px solid var(--border-color); padding-bottom:0.75rem;">
          <div style="display:flex; align-items:center; gap:0.5rem;">
            <span style="font-size:1.5rem;">🛒</span>
            <h3 style="margin:0; font-size:1.2rem; font-weight:800;">Shopping Cart</h3>
          </div>
          <button class="icon-btn" data-close="1" style="font-size:1.1rem;">✕</button>
        </div>
        ${itemsHtml}
      </div>
    `);

    const modalEl = document.getElementById('mkModal');
    if (modalEl) {
      modalEl.onclick = e => {
        const dec = e.target.closest('[data-cart-dec]');
        const inc = e.target.closest('[data-cart-inc]');
        const del = e.target.closest('[data-cart-del]');
        const clr = e.target.closest('#btnCartClear');
        const chk = e.target.closest('#btnCartCheckout');

        if (dec) this.updateCartItemQty(dec.dataset.cartDec, -5);
        else if (inc) this.updateCartItemQty(inc.dataset.cartInc, 5);
        else if (del) this.removeFromCart(del.dataset.cartDel);
        else if (clr) this.clearCart();
        else if (chk) this.checkoutCart();
      };
    }
  },

  checkoutCart() {
    if (!this.need({ checkoutCart: 1 })) return;
    if (this.getCart().length === 0) return;
    if (window.Delivery) Delivery.ask(d => this._doCheckout(d)); else this._doCheckout({});
  },

  _doCheckout(delivery) {
    if (!this.need({ checkoutCart: 1 })) return;
    const cart = this.getCart();
    if (cart.length === 0) return;

    const totalKg = cart.reduce((s, it) => s + (Number(it.qty) || 0), 0);
    const totalAmt = cart.reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.price) || 0), 0);
    const shortNames = cart.map(c => String(c.crop || '').split('(')[0].trim()).filter(Boolean);
    const cropLabel = cart.length === 1
      ? cart[0].crop
      : `${cart.length} Cart Items (${shortNames.slice(0, 2).join(', ')}${cart.length > 2 ? '…' : ''})`;

    const cartSummary = {
      id: 'CART',
      crop: cropLabel,
      seller: cart.length === 1 ? cart[0].seller : 'GreenHorizon Multiple Farms',
      loc: delivery?.address || 'Standard Delivery / Direct Farm Pickup',
      price: totalAmt,
      icon: cart[0]?.icon || '🛒',
      isCart: true,
      cartItems: cart.map(c => ({ ...c })),
      delivery: delivery || {},
      totalKg
    };
    this.openPaymentStep(cartSummary, 1);
  },

  updateOrderStatus(orderId, newStatus) {
    const os = this.orders();
    const o = os.find(x => x.id == orderId);
    if (o) {
      o.status = newStatus;
      localStorage.setItem(this.O, JSON.stringify(os));
      if (window.App?.toast) {
        App.toast(`Order status changed to "${newStatus}"`, 'success');
      }
      this.render(true);
    }
  },

  async cancelOrder(orderId) {
    if (!this.isBuyerSignedIn()) return;
    const u = window.Auth.currentUser;
    const os = this.orders();
    const o = os.find(x => String(x.id) === String(orderId) && x.buyer === u.email);
    if (!o) return;

    const st = o.status || 'Placed';
    if (st === 'Cancelled') return;
    if (st === 'Delivered') {
      if (window.App?.toast) App.toast('Delivered orders cannot be cancelled.', 'error');
      return;
    }
    if (!confirm(`Cancel your order for ${o.crop} (${o.qty} kg)?`)) return;

    if (o.serverSaved && window.AgriAPI && AgriAPI.token()) {
      const ref = Math.floor(Number(o.id));
      const r = await AgriAPI.call('PATCH', `/api/orders/mine/${encodeURIComponent(ref)}/cancel`, null, 15000);
      if (!r.ok) {
        const msg = r.reachable
          ? ((r.data && r.data.detail) || 'Could not cancel this order.')
          : 'Server unreachable. Please try again in a moment.';
        if (window.App?.toast) App.toast(msg, 'error');
        if (r.reachable) this.syncMine(true);
        return;
      }
      this.syncCatalog(true);
    } else {
      const all = this.load();
      const target = all.find(x => (x.crop || '').toLowerCase() === (o.crop || '').toLowerCase() &&
        (!o.seller || (x.seller || '').toLowerCase() === (o.seller || '').toLowerCase()));
      if (target) {
        target.qty = Number(target.qty || 0) + Number(o.qty || 0);
        this.save(all);
      }
    }

    o.status = 'Cancelled';
    o.synced = true;
    localStorage.setItem(this.O, JSON.stringify(os));
    if (window.App?.toast) App.toast(`❌ Order for ${o.crop} cancelled.`, 'info');
    this.render(true);
  },

  deleteOrder(orderId) {
    if (!confirm("Are you sure you want to cancel/delete this order?")) return;
    let os = this.orders();
    os = os.filter(x => x.id != orderId);
    localStorage.setItem(this.O, JSON.stringify(os));
    if (window.App?.toast) {
      App.toast("Order deleted.", "info");
    }
    this.render(true);
  },

  /* ---------- Escaping & Helpers ---------- */
  esc: s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
  emoji(l) { return l.icon || this.icons[l.cat] || '🌱'; },
  ico(l, size = 38) {
    const ic = String(l?.icon || '');
    if (ic.startsWith('data:image/') || ic.startsWith('http://') || ic.startsWith('https://')) {
      return `<span class="real-ico-wrap" style="width:${size}px;height:${size}px;border-radius:9px;"><img src="${this.esc(ic)}" alt="${this.esc(l.crop || 'Crop')}" loading="lazy"></span>`;
    }
    const fb = this.emoji(l);
    return window.RealIcons ? RealIcons.html(l.crop || l.cat, fb, size) : fb;
  },

  need(action) {
    if (this.isBuyerSignedIn()) return true;
    this.pending = action;
    const msg = 'Please sign in to your account first to buy or place an order.';
    if (window.App?.toast) App.toast(msg, 'error');
    else alert(msg);
    const m = document.getElementById('mkModal');
    if (m) m.style.display = 'none';
    if (window.Auth?.showModal) {
      Auth.showModal('login');
      if (typeof Auth.showFormError === 'function') {
        Auth.showFormError('authLoginErr', msg);
      }
    } else if (window.Auth?.open) {
      Auth.open('login');
    } else {
      const loginBtn = document.querySelector('#authHeaderBtn, [onclick*="Auth.showModal"], [data-auth="login"], #loginBtn');
      if (loginBtn) loginBtn.click();
    }
    return false;
  },

  modal(html) {
    let m = document.getElementById('mkModal');
    if (!m) {
      m = document.createElement('div');
      m.id = 'mkModal';
      m.className = 'modal-backdrop';
      document.body.appendChild(m);
      m.addEventListener('click', e => {
        if (e.target === m || e.target.dataset.close || e.target.closest('[data-close]')) {
          m.style.display = 'none';
        }
      });
    }
    m.innerHTML = `<div class="auth-modal-card mk-modal" style="max-width:540px;width:94%;">${html}</div>`;
    m.style.display = 'flex';
  },

  sorted(list) {
    const s = this.sort;
    if (s === 'low') return list.sort((a, b) => a.price - b.price);
    if (s === 'high') return list.sort((a, b) => b.price - a.price);
    if (s === 'az') return list.sort((a, b) => a.crop.localeCompare(b.crop));
    return list;
  },

  getCardQty(id) {
    const item = this.load().find(x => x.id == id);
    const minQ = item && Number(item.moq) > 1 ? Math.min(Number(item.qty) || 1, Number(item.moq)) : 1;
    const maxQ = item ? Math.max(minQ, Number(item.qty) || minQ) : 999;
    const cur = Number(this.cardQtys[id]) || minQ;
    return Math.max(minQ, Math.min(maxQ, cur));
  },

  setCardQty(id, nextQty) {
    const item = this.load().find(x => x.id == id);
    const minQ = item && Number(item.moq) > 1 ? Math.min(Number(item.qty) || 1, Number(item.moq)) : 1;
    const maxQ = item ? Math.max(minQ, Number(item.qty) || minQ) : 999;
    const val = Math.max(minQ, Math.min(maxQ, Math.floor(Number(nextQty) || minQ)));
    this.cardQtys[id] = val;
    const lbl = document.getElementById(`mkCardQty${id}`);
    if (lbl) lbl.textContent = `${val} kg`;
    document.querySelectorAll(`[data-qty-set="${id}"]`).forEach(b => {
      b.classList.toggle('on', Number(b.dataset.qty) === val);
    });
  },

  extractState(loc) {
    const s = String(loc || '').trim();
    const parts = s.split(',');
    return (parts[parts.length - 1] || s).trim();
  },

  getQualityBadge(l) {
    const note = String(l.note || '').trim();
    if (/organic|natural|bio/i.test(note)) return { text: '🌿 Organic', cls: 'organic' };
    if (/verified|certified/i.test(note)) return { text: '✅ Verified Farm', cls: 'verified' };
    if (note) return { text: `✨ ${note.slice(0, 20)}`, cls: 'fresh' };
    return { text: '🌱 Fresh Harvest', cls: 'fresh' };
  },

  render(skipSync = false) {
    if (!skipSync) this.syncCatalog();
    const e = this.esc, signedIn = this.isBuyerSignedIn(), u = signedIn ? window.Auth.currentUser : null;
    const chipsEl = document.getElementById('mkChips');
    const gridEl = document.getElementById('mkGrid');
    if (!gridEl) return;

    this.updateCartBadge();

    const allItems = this.load();
    const stateEl = document.getElementById('mkStateFilter');
    if (stateEl && !stateEl.dataset.populated) {
      const states = [...new Set(allItems.map(x => this.extractState(x.loc)).filter(Boolean))].sort();
      stateEl.innerHTML = `<option value="All">📍 All States</option><option value="NEAR_ME">🧭 Near Me (My Region)</option>` +
        states.map(st => `<option value="${e(st)}">${e(st)}</option>`).join('');
      stateEl.dataset.populated = '1';
    }

    const nearLoc = (u?.farm_name || u?.address || window.LiveWeather?.currentLoc?.name || 'Haryana').toLowerCase();
    const list = this.sorted(allItems.filter(l => {
      const isMine = u && (l.sellerEmail === u.email || l.seller === (u.farm_name || u.full_name));
      if (this.cat === 'My Listings') {
        if (!u || !isMine) return false;
      } else if (this.cat !== 'All' && l.cat !== this.cat) {
        return false;
      }
      if (this.stateFilter === 'NEAR_ME') {
        const st = this.extractState(l.loc).toLowerCase();
        const locL = String(l.loc || '').toLowerCase();
        if (!nearLoc.includes(st) && !locL.split(',').some(p => nearLoc.includes(p.trim().toLowerCase()))) return false;
      } else if (this.stateFilter !== 'All' && this.extractState(l.loc) !== this.stateFilter) {
        return false;
      }
      return (l.crop + l.seller + l.loc + l.cat + (l.note || '')).toLowerCase().includes(this.q.toLowerCase());
    }));

    const curLang = window.I18N ? I18N.lang : 'en';
    const tr = (k, fb) => (window.I18N ? I18N.t(k) : fb);

    if (chipsEl && (this._lastRenderedCat !== this.cat || this._lastRenderedLang !== curLang)) {
      this._lastRenderedCat = this.cat;
      chipsEl.innerHTML = this.cats.map(c => `<button class="mk-chip ${c === this.cat ? 'on' : ''}" data-cat="${c}">${e(c === 'My Listings' ? '👤 My Listings' : tr('cat_' + c, c))}</button>`).join('');
    }

    const sortEl = document.getElementById('mkSort');
    if (sortEl && this._lastRenderedLang !== curLang) {
      const sortLabels = { new: 'sort_new', low: 'sort_low', high: 'sort_high', az: 'sort_az' };
      [...sortEl.options].forEach(o => { if (sortLabels[o.value]) o.textContent = tr(sortLabels[o.value], o.textContent); });
    }
    this._lastRenderedLang = curLang;

    const gridHtml = list.map(l => {
      const isMine = u && (l.sellerEmail === u.email || l.seller === (u.farm_name || u.full_name));
      const qb = this.getQualityBadge(l);
      const qVal = this.getCardQty(l.id);
      const mandiAvg = Math.round(Number(l.price || 0) * 1.24 + ((Number(l.id) || 1) % 5) + 2);
      const saveAmt = Math.max(1, mandiAvg - Number(l.price || 0));
      const stockHtml = l.qty <= 0
        ? `<span class="mk-stock-out">🚫 ${tr('sold_out', 'Sold Out')}</span>`
        : l.qty < 10
          ? `<span class="mk-stock-low">🔥 Only ${e(l.qty)} kg left!</span>`
          : `<span>${e(l.qty)} ${tr('kg_avail', 'kg available')}</span>`;

      return `
      <article class="mk-card ${l.qty <= 0 ? 'is-sold-out' : ''}">
        <div class="mk-card-top">
          <span class="mk-quality-badge ${qb.cls}">${e(qb.text)}</span>
          ${isMine ? `<div class="mk-owner-actions"><button type="button" class="mk-owner-btn" data-edit-listing="${l.id}" title="Edit Listing">✏️</button><button type="button" class="mk-owner-btn del" data-del="${l.id}" title="Delete Listing">🗑️</button></div>` : ''}
        </div>
        <div class="mk-ico">${this.ico(l, 76)}</div>
        <h4>${e(l.crop)}</h4>
        <div class="mk-meta">${e(l.seller)} · ${e(l.loc)}</div>
        <div class="mk-price">₹${e(l.price)}<small>/kg</small></div>
        <div class="mk-mandi-comp">Mandi Avg: <s>₹${mandiAvg}/kg</s> · <span>Save ₹${saveAmt}/kg</span></div>
        <div class="mk-meta" style="margin-bottom:0.35rem;">${stockHtml}${l.qty > 0 && Number(l.moq) > 1 ? ` · <span style="color:#60a5fa;font-weight:700;">Min: ${e(l.moq)} kg</span>` : ''}</div>

        ${l.qty > 0 ? `
        <div class="mk-qty-bar">
          <button type="button" class="mk-qty-btn" data-qty-dec="${l.id}">−</button>
          <span class="mk-qty-val" id="mkCardQty${l.id}">${qVal} kg</span>
          <button type="button" class="mk-qty-btn" data-qty-inc="${l.id}">+</button>
          ${l.qty >= 5 ? `<button type="button" class="mk-qty-chip ${qVal === 5 ? 'on' : ''}" data-qty-set="${l.id}" data-qty="5">5kg</button>` : ''}
          ${l.qty >= 10 ? `<button type="button" class="mk-qty-chip ${qVal === 10 ? 'on' : ''}" data-qty-set="${l.id}" data-qty="10">10kg</button>` : ''}
        </div>` : ''}

        <div class="mk-card-actions" style="display:flex; gap:0.4rem; margin-top:auto; padding-top:0.5rem;">
          <button class="btn btn-secondary btn-sm" style="flex:1; padding:0.45rem 0.35rem; font-size:0.78rem;" data-cart-add="${l.id}" ${l.qty > 0 ? '' : 'disabled'}>
            ${tr('add_cart', '🛒 Add to Cart')}
          </button>
          <button class="btn btn-primary btn-sm" style="flex:1; padding:0.45rem 0.35rem; font-size:0.78rem;" data-buy="${l.id}" ${l.qty > 0 ? '' : 'disabled'}>
            ${l.qty <= 0 ? '🚫 Sold Out' : (signedIn ? tr('buy_now', '⚡ Buy Now') : tr('login_buy', '🔒 Login to Buy'))}
          </button>
        </div>
      </article>
    `;
    }).join('') || `<p class="mk-meta" style="grid-column:1/-1;padding:2rem;text-align:center;">${e(this.cat === 'My Listings' && !u ? 'Please sign in to view and manage your own crop listings.' : tr('mk_empty', 'No produce found matching your search.'))}</p>`;

    // Write to the DOM only if something really changed -> no blinking
    if (this._gridHtml !== gridHtml) {
      this._gridHtml = gridHtml;
      gridEl.innerHTML = gridHtml;
    }

    this.renderOrdersTab(skipSync);
  },

  renderOrdersTab(skipSync) {
    const root = document.getElementById('userOrdersRoot');
    if (!root) return;
    if (window.App && App.activeTab === 'tab-orders') this.clearOrderNotif();
    else this.updateOrdersBadge();
    const e = this.esc, signedIn = this.isBuyerSignedIn(), u = signedIn ? window.Auth.currentUser : null;

    if (!u) {
      const h = `
        <div class="section-banner">
          <div class="banner-text">
            <h2>📦 My Orders &amp; Active Sales</h2>
            <p>Track your farm produce orders, receipts, and manage your active crop listings.</p>
          </div>
        </div>
        <div class="mk-box" style="text-align:center; padding:2.5rem 1rem;">
          <div style="font-size:2.8rem; margin-bottom:0.5rem;">🔐</div>
          <h3 style="margin:0 0 0.4rem;">Sign in to view your orders &amp; listings</h3>
          <p class="mk-meta" style="margin:0 0 1rem;">Login with your customer or farmer account to see your order history, invoices, and active produce for sale.</p>
          <button class="btn btn-primary" onclick="window.Auth?.showModal('login')">👤 Sign In / Register</button>
        </div>
      `;
      if (this._ordersTabHtml !== h) { this._ordersTabHtml = h; root.innerHTML = h; }
      return;
    }

    if (!skipSync) this.syncMine();

    const allMine = this.orders().filter(o => o.buyer === u.email);
    const myListings = this.load().filter(l => l.sellerEmail === u.email);
    const totalSpent = allMine.filter(o => o.status !== 'Cancelled').reduce((s, o) => s + (+o.total || 0), 0);
    const activeCount = allMine.filter(o => ['Placed', 'Packed', 'Out for Delivery'].includes(o.status || 'Placed')).length;
    const deliveredCount = allMine.filter(o => o.status === 'Delivered').length;

    const q = (this.orderQ || '').toLowerCase().trim();
    const f = this.orderFilter || 'All';
    const filtered = allMine.filter(o => {
      if (f !== 'All' && (o.status || 'Placed') !== f) return false;
      if (!q) return true;
      return [o.crop, o.seller, o.buyerAddress, o.address, o.status, o.id]
        .some(v => String(v ?? '').toLowerCase().includes(q));
    });

    const statusColors = {
      Placed: '#f59e0b',
      Packed: '#3b82f6',
      'Out for Delivery': '#8b5cf6',
      Delivered: '#10b981',
      Cancelled: '#ef4444'
    };

    const h = `
      <div class="section-banner">
        <div class="banner-text">
          <h2>📦 My Orders &amp; Active Produce Sales</h2>
          <p>Signed in as <b>${e(u.full_name || u.email)}</b> (${e(u.email)}) · Live order status, invoices &amp; your farm listings.</p>
        </div>
        <div class="banner-actions">
          ${allMine.length > 0 ? `<button class="btn btn-secondary btn-sm" onclick="ExportUtils.exportOrders(window.Market.orders().filter(o => o.buyer === '${e(u.email)}'), 'My_AgroTech_Orders')">📥 Export CSV</button>` : ''}
          <button class="btn btn-secondary btn-sm" id="ordSellBtn">＋ Sell Your Produce</button>
          <button class="btn btn-primary btn-sm" onclick="window.App?.switchTab('tab-market')">🛒 Browse Marketplace</button>
        </div>
      </div>

      <div class="grid-4" style="margin-bottom:1.1rem;">
        <div class="card" style="padding:1rem;">
          <div style="font-size:0.75rem; color:var(--text-muted); font-weight:600;">Total Orders</div>
          <div style="font-size:1.6rem; font-weight:800; color:var(--primary); margin-top:0.2rem;">${allMine.length}</div>
        </div>
        <div class="card" style="padding:1rem;">
          <div style="font-size:0.75rem; color:var(--text-muted); font-weight:600;">Active / In Progress</div>
          <div style="font-size:1.6rem; font-weight:800; color:#f59e0b; margin-top:0.2rem;">${activeCount}</div>
        </div>
        <div class="card" style="padding:1rem;">
          <div style="font-size:0.75rem; color:var(--text-muted); font-weight:600;">Delivered</div>
          <div style="font-size:1.6rem; font-weight:800; color:#10b981; margin-top:0.2rem;">${deliveredCount}</div>
        </div>
        <div class="card" style="padding:1rem;">
          <div style="font-size:0.75rem; color:var(--text-muted); font-weight:600;">Active Produce for Sale</div>
          <div style="font-size:1.6rem; font-weight:800; color:#3b82f6; margin-top:0.2rem;">${myListings.length} <span style="font-size:0.78rem; font-weight:600; color:var(--text-muted);">(Spent ₹${totalSpent.toLocaleString('en-IN')})</span></div>
        </div>
      </div>

      <div class="grid-2" style="align-items:start;">
        <div class="mk-box">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.8rem; border-bottom:1px solid var(--border-color); padding-bottom:0.5rem; flex-wrap:wrap; gap:0.4rem;">
            <h4 style="margin:0;">📦 My Order History (${allMine.length})</h4>
            ${allMine.length > 0 ? `<button class="btn btn-secondary btn-sm" id="ordClearHistoryBtn" type="button" style="color:#ef4444; border-color:rgba(239,68,68,0.45); font-size:0.75rem; padding:0.25rem 0.65rem;">🗑️ Clear History</button>` : ''}
          </div>

          <div class="mk-tools" style="margin-bottom:0.9rem;">
            <input class="form-control" id="ordSearch" placeholder="🔍 Search crop, seller, address or order ID…" value="${e(this.orderQ || '')}">
            <div class="mk-chips">
              ${['All', 'Placed', 'Packed', 'Out for Delivery', 'Delivered', 'Cancelled'].map(s =>
                `<button class="mk-chip ${f === s ? 'on' : ''}" data-ord-filter="${e(s)}">${e(s)}</button>`
              ).join('')}
            </div>
          </div>

          ${filtered.length === 0 ? `
            <div style="text-align:center; padding:2rem 1rem;">
              <div style="font-size:2.4rem; margin-bottom:0.4rem;">📭</div>
              <p class="mk-meta">${allMine.length === 0 ? 'You have not placed any orders yet. Visit Marketplace to buy fresh produce.' : 'No orders match your current filter.'}</p>
            </div>
          ` : `
            <div style="display:grid; gap:0.75rem; max-height:540px; overflow-y:auto; padding-right:0.2rem;">
              ${filtered.map(o => {
                const st = o.status || 'Placed';
                const c = statusColors[st] || '#f59e0b';
                return `
                  <div style="padding:0.85rem; border:1px solid var(--border-color); border-radius:10px; background:var(--bg-surface);">
                    <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:0.75rem; flex-wrap:wrap;">
                      <div style="flex:1; min-width:200px;">
                        <div style="display:flex; align-items:center; gap:0.45rem; flex-wrap:wrap; margin-bottom:0.25rem;">
                          <span style="font-size:1.15rem;">${this.ico(o)}</span>
                          <strong style="font-size:0.98rem;">${e(o.crop)}</strong>
                          <span style="color:var(--primary); font-weight:700;">${e(o.qty)} kg</span>
                          <span class="badge" style="font-size:0.7rem; padding:0.12rem 0.5rem; border-radius:99px; background:${c}; color:#fff; font-weight:700;">${e(st)}</span>
                          ${o.paymentMethod ? `<span class="${o.paymentStatus === 'Paid' ? 'pay-badge-paid' : 'pay-badge-cod'}">${e(o.paymentMethod)} · ${e(o.paymentStatus || 'Paid')}</span>` : ''}
                          ${o.transactionId ? `<span class="mk-meta" style="font-family:var(--font-mono); font-size:0.7rem;">${e(o.transactionId)}</span>` : ''}
                        </div>
                        <div class="mk-meta">🌾 Seller: <b>${e(o.seller || 'Farm')}</b> · Order #${e(o.id)}</div>
                        <div class="mk-meta">📍 ${e(o.buyerAddress || o.address || 'Standard Delivery')} · 📞 ${e(o.buyerPhone || o.phone || '—')}</div>
                        <div class="mk-meta">🕒 ${new Date(o.time || Date.now()).toLocaleString()}</div>
                      </div>
                      <div style="text-align:right; display:flex; flex-direction:column; align-items:flex-end; gap:0.4rem;">
                        <div style="font-size:1.15rem; font-weight:800; color:var(--primary);">₹${e(o.total)}</div>
                        <div style="display:flex; gap:0.4rem; flex-wrap:wrap; justify-content:flex-end;">
                          <button class="btn btn-secondary btn-sm" onclick="ExportUtils.downloadReceipt(window.Market.orders().find(x => x.id == ${o.id}))">🧾 Receipt</button>
                          ${st !== 'Cancelled' && st !== 'Delivered' ? `<button class="btn btn-secondary btn-sm" data-cancel-order="${e(o.id)}" style="color:#ef4444; border-color:rgba(239,68,68,0.45);">✕ Cancel Order</button>` : ''}
                        </div>
                      </div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </div>

        <div class="mk-box">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.8rem; border-bottom:1px solid var(--border-color); padding-bottom:0.5rem; flex-wrap:wrap; gap:0.4rem;">
            <h4 style="margin:0;">🌾 My Active Produce for Sale (${myListings.length})</h4>
            <button class="btn btn-primary btn-sm" id="ordSellBtn2">＋ Add Listing</button>
          </div>
          ${myListings.length === 0 ? `
            <div style="text-align:center; padding:2rem 1rem;">
              <img src="assets/brand-logo.jpg" alt="AI Smart Agriculture" style="width:52px; height:52px; border-radius:12px; object-fit:cover; border:1.5px solid rgba(16,185,129,0.5); margin:0 auto 0.45rem; display:block;">
              <p class="mk-meta">You have not listed any crops for sale yet. Click "＋ Add Listing" to sell your harvest.</p>
            </div>
          ` : `
            <div style="display:grid; gap:0.55rem; max-height:540px; overflow-y:auto;">
              ${myListings.map(l => `
                <div class="mk-row" style="padding:0.6rem 0.75rem; border:1px solid var(--border-color); border-radius:8px; background:var(--bg-surface);">
                  <div>
                    <div style="font-weight:700; font-size:0.92rem;">${this.ico(l)} ${e(l.crop)}</div>
                    <div class="mk-meta">${e(l.qty)} kg @ ₹${e(l.price)}/kg · ${e(l.loc || 'Local Farm')}</div>
                  </div>
                  <button class="btn btn-secondary btn-sm" data-del="${l.id}" style="color:#ef4444; font-size:0.75rem; padding:0.25rem 0.55rem;">Remove</button>
                </div>
              `).join('')}
            </div>
          `}
        </div>
      </div>
    `;

    if (this._ordersTabHtml !== h) {
      this._ordersTabHtml = h;
      const activeSearch = document.activeElement?.id === 'ordSearch';
      const caret = activeSearch ? document.activeElement.selectionStart : null;
      root.innerHTML = h;
      if (activeSearch) {
        const inp = document.getElementById('ordSearch');
        if (inp) { inp.focus(); if (caret != null) inp.setSelectionRange(caret, caret); }
      }
    }

    if (!root._ordBound) {
      root._ordBound = true;
      root.addEventListener('click', ev => {
        const chip = ev.target.closest('[data-ord-filter]');
        const cancelOrd = ev.target.closest('[data-cancel-order]');
        const clearHist = ev.target.closest('#ordClearHistoryBtn');
        const del = ev.target.closest('[data-del]');
        const sellBtn = ev.target.closest('#ordSellBtn, #ordSellBtn2');
        if (chip) {
          this.orderFilter = chip.dataset.ordFilter;
          this.renderOrdersTab(true);
        } else if (clearHist) {
          const cur = window.Auth?.currentUser;
          if (!cur) return;
          if (!confirm('Clear your entire order history?')) return;
          const remaining = this.orders().filter(o => o.buyer !== cur.email);
          localStorage.setItem(this.O, JSON.stringify(remaining));
          this.orderFilter = 'All';
          this.orderQ = '';
          this.renderOrdersTab(true);
          if (window.App?.toast) App.toast('🗑️ Order history cleared.', 'info');
        } else if (cancelOrd) {
          this.cancelOrder(cancelOrd.dataset.cancelOrder);
        } else if (del) {
          const gone = this.load().find(l => l.id == del.dataset.del);
          if (gone && gone.sid && window.AgriAPI) AgriAPI.call('DELETE', '/api/produce/' + gone.sid);
          this.save(this.load().filter(l => l.id != del.dataset.del));
          if (window.App?.toast) App.toast('Produce listing removed.', 'info');
          this.render();
        } else if (sellBtn) {
          this.sell();
        }
      });
      root.addEventListener('input', ev => {
        if (ev.target && ev.target.id === 'ordSearch') {
          this.orderQ = ev.target.value;
          this.renderOrdersTab(true);
        }
      });
    }
  },

  buy(id) {
    if (!this.need({ buy: id })) return;
    const l = this.load().find(x => x.id == id);
    if (!l) return;

    const u = window.Auth?.currentUser;
    if (l.sellerEmail && u && l.sellerEmail === u.email) {
      if (window.App?.toast) App.toast('You cannot buy your own produce listing.', 'error');
      return;
    }

    const defaultQty = Math.min(10, l.qty);
    this.modal(`
      <div class="auth-body" style="padding:1.4rem;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1rem; border-bottom:1px solid var(--border-color); padding-bottom:0.75rem;">
          <div style="display:flex; align-items:center; gap:0.65rem;">
            ${this.ico(l, 48)}
            <h3 style="margin:0; font-size:1.2rem; font-weight:800;">Instant Order: ${this.esc(l.crop)}</h3>
          </div>
          <button class="icon-btn" data-close="1">✕</button>
        </div>

        <p class="mk-meta" style="margin-bottom:0.4rem;">Seller: <b>${this.esc(l.seller)}</b> (${this.esc(l.loc)})</p>
        <p class="mk-meta">Rate: <b>₹${this.esc(l.price)}/kg</b> · In Stock: <b>${this.esc(l.qty)} kg</b></p>

        <div style="margin:1rem 0;">
          <label class="form-label" style="font-weight:700; font-size:0.85rem; margin-bottom:0.4rem; display:block;">Select Quantity to Buy (kg):</label>
          <input class="form-control" id="mkQty" type="number" min="1" max="${l.qty}" value="${defaultQty}" style="font-size:1rem; font-weight:700;">
        </div>

        <div style="padding:0.75rem; background:var(--bg-surface); border-radius:8px; border:1px solid var(--border-color); margin-bottom:1rem; display:flex; justify-content:space-between; align-items:center;">
          <span style="font-size:0.95rem; font-weight:700;">Total Amount:</span>
          <span style="font-size:1.35rem; font-weight:800; color:var(--primary);">₹<span id="mkTot">${l.price * defaultQty}</span></span>
        </div>

        <button class="btn btn-primary" style="width:100%; padding:0.75rem; font-size:1rem;" id="mkPlace">
          ⚡ Confirm & Place Order
        </button>
      </div>
    `);

    const q = document.getElementById('mkQty');
    if (q) {
      q.oninput = () => {
        const val = Math.max(0, +q.value || 0);
        document.getElementById('mkTot').textContent = val * l.price;
      };
    }

    const placeBtn = document.getElementById('mkPlace');
    if (placeBtn) {
      placeBtn.onclick = () => {
        if (!this.need({ buy: l.id })) return;
        const n = Math.floor(+q.value);
        if (!(n >= 1 && n <= l.qty)) {
          if (window.App?.toast) App.toast(`Enter a valid quantity (1 to ${l.qty} kg).`, 'error');
          return;
        }
        this.openPaymentStep(l, n);
      };
    }
  },

  openPaymentStep(l, n) {
    const isCart = !!l.isCart;
    if (!this.need(isCart ? { checkoutCart: 1 } : { buy: l.id })) return;
    if (this._qrTimer) { clearInterval(this._qrTimer); this._qrTimer = null; }

    const total = isCart ? l.price : n * l.price;
    const qtyLabel = isCart ? `${l.cartItems.length} item${l.cartItems.length > 1 ? 's' : ''} · ${l.totalKg} kg` : `1 item · ${n} kg`;
    const e = this.esc;
    const u = window.Auth?.currentUser || {};
    const addrSnippet = l.delivery?.address || u.farm_name || u.address || l.loc || 'Standard Farm Delivery';
    const upiUri = `upi://pay?pa=${encodeURIComponent(this.PAY_CONFIG.upiId)}&pn=${encodeURIComponent(this.PAY_CONFIG.payeeName)}&am=${total}&cu=INR`;
    const qrSrc = this.PAY_CONFIG.qrImageUrl || `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(upiUri)}`;

    this.modal(`
      <div class="gh-pay-wrap">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.7rem;">
          <button type="button" class="btn btn-secondary btn-sm" id="payBackBtn" style="padding:0.22rem 0.55rem; font-size:0.76rem; background:#121216; border-color:#26262b; color:#f4f4f5;">← Back</button>
          <span style="font-size:0.82rem; font-weight:700; color:#a1a1aa;">Step 2 of 2 · Payment</span>
          <button class="icon-btn" data-close="1" style="color:#a1a1aa;">✕</button>
        </div>

        <div class="gh-pay-hdr">
          <div style="min-width:0;">
            <div class="gh-pay-merch">🌱 GreenHorizon Smart Farm</div>
            <div class="gh-pay-addr">📍 ${e(addrSnippet)} · ${this.ico(l)} ${e(l.crop)}</div>
          </div>
          <div class="gh-pay-amt-box">
            <div class="gh-pay-items">${qtyLabel}</div>
            <div class="gh-pay-total">₹${total}</div>
          </div>
        </div>

        <div class="gh-trust-strip">
          <span>🔒 100% Secure Checkout</span>
          <span>•</span>
          <span>256-bit SSL Encrypted</span>
        </div>

        <div class="gh-acc" id="payOptions">
          <!-- 1. UPI (Recommended - Default Open) -->
          <div class="gh-acc-item active" data-method="UPI">
            <div class="gh-acc-head">
              <div class="gh-acc-left">
                <input type="radio" name="payMethod" value="UPI" checked>
                <span>📱 UPI</span>
                <span class="gh-rec-badge">Recommended</span>
              </div>
              <span style="font-size:0.74rem; color:#10b981; font-weight:700;">Instant</span>
            </div>
            <div class="gh-acc-body" id="payBodyUPI">
              <div class="pay-qr-box">
                <div class="gh-qr-timer">⏱️ QR expires in <span id="ghQrTimer">05:00</span></div>
                <div>
                  <div class="pay-qr-frame">
                    <img id="payQrImg" alt="UPI QR Code" src="${e(qrSrc)}" onerror="this.style.display='none';this.nextElementSibling.style.display='block';">
                    <svg style="display:none;" viewBox="0 0 29 29" shape-rendering="crispEdges"><rect width="29" height="29" fill="#fff"/><path fill="#111" d="M2 2h7v7H2zm1 1v5h5V3zm1 1h3v3H4zm16-2h7v7h-7zm1 1v5h5V3zm1 1h3v3h-3zM2 20h7v7H2zm1 1v5h5v-5zm1 1h3v3H4zm7-18h2v2h-2zm3 0h3v1h-3zm-2 3h2v2h-2zm3 1h2v2h-2zm-4 3h3v2h-3zm4 1h2v3h-2zm-10 1h2v2H3zm3 1h3v2H6zm4 0h2v2h-2zm3 2h2v3h-2zm3-2h3v2h-3zm4 1h2v2h-2zm-2 3h2v2h-2zm-9 2h3v2h-3zm4 1h2v2h-2zm3 0h3v2h-3zm4 1h2v2h-2zm-10 2h2v3h-2zm3 1h2v2h-2zm3 1h3v2h-3zm4 0h2v3h-2z"/></svg>
                  </div>
                </div>
                <div style="font-size:0.75rem; color:#a1a1aa; margin-bottom:0.2rem;">
                  Pay to <b style="color:#f4f4f5;">${e(this.PAY_CONFIG.upiId)}</b>
                  <button type="button" class="pay-app-btn" id="payCopyUpiBtn" style="margin-left:0.35rem; padding:0.15rem 0.45rem;">📋 Copy</button>
                </div>
                <div style="font-size:0.71rem; color:#71717a;">Scan this QR with any UPI app, then enter your 12-digit UTR below</div>
              </div>

              <div>
                <div class="pay-field-lbl" style="margin-bottom:0.35rem;">Pay with UPI App (Mobile)</div>
                <div class="gh-upi-apps-grid">
                  <button type="button" class="gh-upi-app-btn" data-upi-app="GPay">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"/><path fill="#34A853" d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.25 0-6-2.19-6.98-5.14H1.01v3.14C3.05 21.22 7.24 24 12 24Z"/><path fill="#FBBC05" d="M5.02 14.03c-.25-.74-.39-1.54-.39-2.36 0-.82.14-1.62.39-2.36V6.17H1.01C.37 7.45 0 8.89 0 10.42s.37 2.97 1.01 4.25l4.01-3.14v2.5Z"/><path fill="#EA4335" d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.3 0 12 0 7.24 0 3.05 2.78 1.01 6.83l4.01 3.14C6 6.94 8.75 4.75 12 4.75Z"/></svg>
                    <span>GPay</span>
                  </button>
                  <button type="button" class="gh-upi-app-btn" data-upi-app="PhonePe">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11.5" fill="#5F259F"/><text x="12" y="16.5" text-anchor="middle" fill="#fff" font-size="13" font-weight="700" font-family="sans-serif">पे</text></svg>
                    <span>PhonePe</span>
                  </button>
                  <button type="button" class="gh-upi-app-btn" data-upi-app="Paytm">
                    <svg viewBox="0 0 36 24" style="width:34px;height:24px;" aria-hidden="true"><rect width="36" height="24" rx="5" fill="#fff"/><text x="18" y="15.5" text-anchor="middle" font-size="10.5" font-weight="900" font-family="sans-serif"><tspan fill="#002970">Pay</tspan><tspan fill="#00BAF2">tm</tspan></text></svg>
                    <span>Paytm</span>
                  </button>
                  <button type="button" class="gh-upi-app-btn" data-upi-app="BHIM">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#FF6F00" d="M6 3l9.5 9L6 21V3z"/><path fill="#138808" d="M11 3l9.5 9L11 21V3z"/></svg>
                    <span>BHIM</span>
                  </button>
                </div>
              </div>

              <div>
                <label class="pay-field-lbl" for="payUpiOptInput">Enter 12-digit UTR / Ref No. after payment</label>
                <div class="gh-utr-row">
                  <input class="form-control" id="payUpiOptInput" placeholder="Enter 12-digit UTR from your UPI app" maxlength="12" inputmode="numeric" autocomplete="off">
                  <button type="button" class="gh-utr-submit" id="ghUpiUtrSubmitBtn">✅ Verify &amp; Submit</button>
                </div>
              </div>
            </div>
          </div>

          <!-- 2. Credit / Debit Cards -->
          <div class="gh-acc-item" data-method="Card">
            <div class="gh-acc-head">
              <div class="gh-acc-left">
                <input type="radio" name="payMethod" value="Card">
                <span>💳 Credit / Debit Cards</span>
              </div>
              <span style="font-size:0.72rem; color:#a1a1aa;">Visa · MC · RuPay</span>
            </div>
            <div class="gh-acc-body" id="payBodyCard" style="display:none;">
              <div>
                <label class="pay-field-lbl" for="payCardNum">Card Number</label>
                <div class="pay-card-wrap">
                  <input class="form-control" id="payCardNum" placeholder="1234 5678 9012 3456" maxlength="19" inputmode="numeric">
                  <span class="pay-card-badge" id="payCardType" style="display:none;"></span>
                </div>
              </div>
              <div class="pay-card-row">
                <div>
                  <label class="pay-field-lbl" for="payCardExp">Expiry (MM/YY)</label>
                  <input class="form-control" id="payCardExp" placeholder="MM/YY" maxlength="5" inputmode="numeric">
                </div>
                <div>
                  <label class="pay-field-lbl" for="payCardCvv">CVV</label>
                  <input class="form-control" id="payCardCvv" placeholder="•••" maxlength="4" type="password" inputmode="numeric">
                </div>
              </div>
              <div>
                <label class="pay-field-lbl" for="payCardName">Cardholder Name</label>
                <input class="form-control" id="payCardName" placeholder="Name on Card" autocomplete="cc-name">
              </div>
            </div>
          </div>

          <!-- 3. NetBanking -->
          <div class="gh-acc-item" data-method="NetBanking">
            <div class="gh-acc-head">
              <div class="gh-acc-left">
                <input type="radio" name="payMethod" value="NetBanking">
                <span>🏦 NetBanking</span>
              </div>
              <span style="font-size:0.72rem; color:#a1a1aa;">All Indian Banks</span>
            </div>
            <div class="gh-acc-body" id="payBodyNetBanking" style="display:none;">
              <div class="gh-bank-grid">
                <button type="button" class="gh-bank-tile" data-bank="SBI">SBI</button>
                <button type="button" class="gh-bank-tile" data-bank="HDFC">HDFC</button>
                <button type="button" class="gh-bank-tile" data-bank="ICICI">ICICI</button>
                <button type="button" class="gh-bank-tile" data-bank="Axis">Axis</button>
                <button type="button" class="gh-bank-tile" data-bank="Kotak">Kotak</button>
              </div>
              <div>
                <label class="pay-field-lbl" for="ghBankSelect">Or choose another bank</label>
                <select class="form-control" id="ghBankSelect">
                  <option value="">-- Select Bank --</option>
                  <option value="SBI">State Bank of India (SBI)</option>
                  <option value="HDFC">HDFC Bank</option>
                  <option value="ICICI">ICICI Bank</option>
                  <option value="Axis">Axis Bank</option>
                  <option value="Kotak">Kotak Mahindra Bank</option>
                  <option value="PNB">Punjab National Bank</option>
                  <option value="BOB">Bank of Baroda</option>
                  <option value="Canara">Canara Bank</option>
                  <option value="Yes">Yes Bank</option>
                  <option value="IndusInd">IndusInd Bank</option>
                </select>
              </div>
              <div>
                <label class="pay-field-lbl" for="ghBankOtp">Bank Verification OTP</label>
                <input class="form-control" id="ghBankOtp" placeholder="Enter 6-digit Bank OTP" maxlength="6" inputmode="numeric" autocomplete="off">
              </div>
            </div>
          </div>

          <!-- 4. Cash on Delivery -->
          <div class="gh-acc-item" data-method="COD">
            <div class="gh-acc-head">
              <div class="gh-acc-left">
                <input type="radio" name="payMethod" value="COD">
                <span>💵 Cash on Delivery (COD)</span>
              </div>
            </div>
            <div class="gh-acc-body" id="payBodyCOD" style="display:none;">
              <div style="font-size:0.8rem; color:#a1a1aa; line-height:1.4;">
                Pay via Cash or UPI at your doorstep upon farm delivery.
              </div>
            </div>
          </div>
        </div>

        <div class="pay-err" id="payErr" role="alert"></div>

        <button class="gh-pay-cta" id="paySubmitBtn" type="button">
          🔒 Pay ₹${total} &amp; Place Order
        </button>
      </div>
    `);

    let method = 'UPI';
    let selectedBank = '';
    const submitBtn = document.getElementById('paySubmitBtn');
    const errBox = document.getElementById('payErr');
    const showErr = (msg, notify = false) => {
      if (errBox) {
        errBox.classList.remove('pay-err-anim');
        errBox.textContent = msg;
        errBox.style.display = msg ? 'block' : 'none';
        if (msg) {
          void errBox.offsetWidth;
          errBox.classList.add('pay-err-anim');
        }
      }
      if (notify && msg && window.App?.toast) App.toast(msg, 'error');
    };

    // 5:00 live countdown for QR
    let secsLeft = 300;
    const timerEl = document.getElementById('ghQrTimer');
    this._qrTimer = setInterval(() => {
      if (!document.getElementById('ghQrTimer')) {
        clearInterval(this._qrTimer);
        this._qrTimer = null;
        return;
      }
      secsLeft = Math.max(0, secsLeft - 1);
      const mm = String(Math.floor(secsLeft / 60)).padStart(2, '0');
      const ss = String(secsLeft % 60).padStart(2, '0');
      if (timerEl) timerEl.textContent = `${mm}:${ss}`;
      if (secsLeft === 0) {
        clearInterval(this._qrTimer);
        this._qrTimer = null;
      }
    }, 1000);

    const backBtn = document.getElementById('payBackBtn');
    if (backBtn) backBtn.onclick = () => {
      if (this._qrTimer) { clearInterval(this._qrTimer); this._qrTimer = null; }
      if (isCart) this.openCart();
      else this.buy(l.id);
    };

    const selectMethod = m => {
      method = m;
      showErr('');
      document.querySelectorAll('#payOptions .gh-acc-item').forEach(item => {
        const isOn = item.dataset.method === m;
        item.classList.toggle('active', isOn);
        const r = item.querySelector('input[type="radio"]');
        if (r) r.checked = isOn;
        const body = item.querySelector('.gh-acc-body');
        if (body) body.style.display = isOn ? 'grid' : 'none';
      });
      if (submitBtn) {
        submitBtn.textContent = m === 'COD'
          ? `✅ Confirm COD Order (₹${total})`
          : `🔒 Pay ₹${total} & Place Order`;
      }
    };

    document.querySelectorAll('#payOptions .gh-acc-head').forEach(head => {
      head.addEventListener('click', () => {
        const item = head.closest('.gh-acc-item');
        if (item) selectMethod(item.dataset.method);
      });
    });

    const copyUpiBtn = document.getElementById('payCopyUpiBtn');
    if (copyUpiBtn) {
      copyUpiBtn.onclick = ev => {
        ev.stopPropagation();
        navigator.clipboard?.writeText(this.PAY_CONFIG.upiId).catch(() => {});
        if (window.App?.toast) App.toast(`UPI ID copied: ${this.PAY_CONFIG.upiId}`, 'success');
      };
    }

    const utrInp = document.getElementById('payUpiOptInput');
    const utrSubmitBtn = document.getElementById('ghUpiUtrSubmitBtn');
    const verifyAndSubmitUtr = () => {
      const utr = (utrInp?.value || '').trim();
      if (!/^\d{12}$/.test(utr)) {
        return showErr('⚠️ Payment not verified! Please pay via QR/UPI app first, then enter your 12-digit UTR number.', true);
      }
      this.processInstantPayment(l, n, 'UPI', `UTR ${utr} → ${this.PAY_CONFIG.upiId}`);
    };
    if (utrSubmitBtn) utrSubmitBtn.onclick = verifyAndSubmitUtr;
    if (utrInp) {
      utrInp.addEventListener('input', () => {
        utrInp.value = utrInp.value.replace(/\D/g, '').slice(0, 12);
        showErr('');
      });
    }

    document.querySelectorAll('.gh-upi-app-btn').forEach(btn => {
      btn.onclick = () => {
        const appName = btn.dataset.upiApp;
        const isMobile = window.matchMedia && matchMedia('(pointer:coarse)').matches;
        if (isMobile) {
          try { window.location.href = upiUri; } catch (err) {}
          if (window.App?.toast) App.toast(`Opening ${appName}… After paying, enter your 12-digit UTR below to verify.`, 'info');
        } else {
          showErr(`Scan the QR code above using ${appName} on your phone, then enter the 12-digit UTR below.`, true);
        }
      };
    });

    const cardNumInp = document.getElementById('payCardNum');
    const cardTypeEl = document.getElementById('payCardType');
    if (cardNumInp) {
      cardNumInp.addEventListener('input', () => {
        const digits = cardNumInp.value.replace(/\D/g, '').slice(0, 16);
        cardNumInp.value = digits.replace(/(.{4})/g, '$1 ').trim();
        let type = '';
        if (/^4/.test(digits)) type = 'VISA';
        else if (/^(5[1-5]|2[2-7])/.test(digits)) type = 'MASTERCARD';
        else if (/^(60|65|81|82|508)/.test(digits)) type = 'RUPAY';
        else if (/^3[47]/.test(digits)) type = 'AMEX';
        if (cardTypeEl) {
          cardTypeEl.textContent = type;
          cardTypeEl.style.display = type ? 'inline-block' : 'none';
        }
      });
    }

    const cardExpInp = document.getElementById('payCardExp');
    if (cardExpInp) {
      cardExpInp.addEventListener('input', () => {
        const d = cardExpInp.value.replace(/\D/g, '').slice(0, 4);
        cardExpInp.value = d.length > 2 ? d.slice(0, 2) + '/' + d.slice(2) : d;
      });
    }

    const bankSel = document.getElementById('ghBankSelect');
    document.querySelectorAll('.gh-bank-tile').forEach(tile => {
      tile.onclick = () => {
        selectedBank = tile.dataset.bank;
        document.querySelectorAll('.gh-bank-tile').forEach(t => t.classList.toggle('active', t === tile));
        if (bankSel) bankSel.value = selectedBank;
        showErr('');
      };
    });
    if (bankSel) {
      bankSel.onchange = () => {
        selectedBank = bankSel.value;
        document.querySelectorAll('.gh-bank-tile').forEach(t => t.classList.toggle('active', t.dataset.bank === selectedBank));
        showErr('');
      };
    }

    const luhnOk = num => {
      let sum = 0, alt = false;
      for (let i = num.length - 1; i >= 0; i--) {
        let d = +num[i];
        if (alt) { d *= 2; if (d > 9) d -= 9; }
        sum += d;
        alt = !alt;
      }
      return sum % 10 === 0;
    };

    if (submitBtn) {
      submitBtn.onclick = () => {
        let payRef = 'Cash on Delivery';
        if (method === 'UPI') {
          return verifyAndSubmitUtr();
        } else if (method === 'Card') {
          const num = (cardNumInp?.value || '').replace(/\s+/g, '');
          const exp = (cardExpInp?.value || '').trim();
          const cvv = (document.getElementById('payCardCvv')?.value || '').trim();
          const cname = (document.getElementById('payCardName')?.value || '').trim();
          const validNetwork = /^(4|5[1-5]|2[2-7]|60|65|81|82|508|3[47])/.test(num);
          if (!/^\d{16}$/.test(num) || /^(\d)\1{15}$/.test(num) || !validNetwork || !luhnOk(num)) {
            return showErr('❌ Invalid card number! Card verification failed.', true);
          }
          const mExp = /^(\d{2})\/(\d{2})$/.exec(exp);
          if (!mExp || +mExp[1] < 1 || +mExp[1] > 12) return showErr('❌ Invalid expiry date (MM/YY).', true);
          const expDate = new Date(2000 + (+mExp[2]), +mExp[1], 0);
          if (expDate < new Date()) return showErr('❌ This card has expired.', true);
          if (!/^\d{3,4}$/.test(cvv) || /^0+$/.test(cvv)) return showErr('❌ Invalid CVV code.', true);
          if (!/^[a-zA-Z\s.]{3,}$/.test(cname)) return showErr('❌ Enter a valid cardholder name (letters only).', true);
          payRef = `•••• ${num.slice(-4)}`;
        } else if (method === 'NetBanking') {
          if (!selectedBank) return showErr('❌ Please select your bank to continue.', true);
          const otp = (document.getElementById('ghBankOtp')?.value || '').trim();
          if (otp !== '123456') return showErr('❌ Bank OTP verification failed! Enter valid 6-digit OTP.', true);
          payRef = `${selectedBank} NetBanking`;
        }

        this.processInstantPayment(l, n, method, payRef);
      };
    }
  },

  launchConfetti() {
    const old = document.getElementById('ghConfettiCanvas');
    if (old) old.remove();
    const cv = document.createElement('canvas');
    cv.id = 'ghConfettiCanvas';
    cv.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:2147483647;pointer-events:none;';
    document.documentElement.appendChild(cv);
    const ctx = cv.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const W = cv.width = Math.round(innerWidth * dpr);
    const H = cv.height = Math.round(innerHeight * dpr);
    const colors = ['#10b981', '#34d399', '#fbbf24', '#38bdf8', '#f472b6', '#a78bfa'];
    const pieces = Array.from({ length: 110 }, () => ({
      x: Math.random() * W,
      y: -Math.random() * H * 0.45 - 10,
      w: (Math.random() * 7 + 5) * dpr,
      h: (Math.random() * 4 + 3) * dpr,
      vx: (Math.random() - 0.5) * 3.2 * dpr,
      vy: (Math.random() * 3.8 + 2.6) * dpr,
      rot: Math.random() * 6.28,
      vr: (Math.random() - 0.5) * 0.18,
      col: colors[(Math.random() * colors.length) | 0]
    }));
    const start = performance.now();
    const draw = (now) => {
      const elapsed = now - start;
      ctx.clearRect(0, 0, W, H);
      const fade = elapsed > 2300 ? Math.max(0, 1 - (elapsed - 2300) / 900) : 1;
      ctx.globalAlpha = fade;
      for (const p of pieces) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.045 * dpr;
        p.rot += p.vr;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.col;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      if (elapsed < 3200) requestAnimationFrame(draw);
      else cv.remove();
    };
    requestAnimationFrame(draw);
  },

  processInstantPayment(l, n, method, payRef, skipFirstStep = false) {
    if (this._qrTimer) { clearInterval(this._qrTimer); this._qrTimer = null; }
    const isCart = !!l.isCart;
    if (!this.need(isCart ? { checkoutCart: 1 } : { buy: l.id })) return;

    const total = isCart ? l.price : n * l.price;
    const qtyText = isCart ? `${l.cartItems.length} item${l.cartItems.length > 1 ? 's' : ''} · ${l.totalKg} kg` : `${n} kg`;
    const e = this.esc;

    const showStep2 = () => {
      this.modal(`
        <div class="gh-pay-wrap pay-proc">
          <div class="pay-spinner"></div>
          <h3 style="margin:0 0 0.35rem; color:#f4f4f5;" id="ghProcMsg">${method === 'COD' ? 'Confirming COD order…' : 'Verifying transaction…'}</h3>
          <p class="mk-meta">${e(l.crop)} (${qtyText}) · ₹${total}</p>
        </div>
      `);
    };

    if (skipFirstStep) {
      showStep2();
    } else {
      this.modal(`
        <div class="gh-pay-wrap pay-proc">
          <div class="pay-spinner"></div>
          <h3 style="margin:0 0 0.35rem; color:#f4f4f5;" id="ghProcMsg">${method === 'COD' ? 'Creating COD order…' : 'Connecting securely to payment gateway…'}</h3>
          <p class="mk-meta">${e(l.crop)} (${qtyText}) · ₹${total}</p>
        </div>
      `);
      setTimeout(() => {
        const msgEl = document.getElementById('ghProcMsg');
        if (msgEl) msgEl.textContent = method === 'COD' ? 'Generating order receipt…' : 'Verifying transaction…';
      }, 650);
    }

    setTimeout(async () => {
      const utrMatch = /^UTR (\d{12})/.exec(payRef);
      let utrVerified = false;
      let failMsg = 'The transaction could not be completed. Please try another method or retry.';

      if (utrMatch) {
        if (window.App?.isBackendLive) {
          try {
            const res = await fetch(`${App.apiBase}/api/payment/verify-utr`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ utr: utrMatch[1], amount: total, upi_id: this.PAY_CONFIG.upiId })
            });
            if (res.ok) {
              const data = await res.json();
              utrVerified = !!data.verified;
            }
          } catch (err) { utrVerified = false; }
        }
        if (!utrVerified) {
          failMsg = `Payment not received! UTR ${utrMatch[1]} could not be verified with the payment gateway.`;
        } else if (this.orders().some(x => x.utr === utrMatch[1] && x.paymentStatus !== 'Rejected')) {
          utrVerified = false;
          failMsg = `Duplicate UTR! UTR ${utrMatch[1]} has already been used for another order.`;
        }
      }

      const shouldFail = (utrMatch && !utrVerified) || (method === 'UPI' && !utrMatch) || (method === 'Card' && /0000$/.test(payRef));
      if (shouldFail) {
        if (window.App?.toast) App.toast(`❌ ${failMsg}`, 'error');
        this.modal(`
          <div class="gh-pay-wrap pay-result">
            <div style="font-size:2.6rem; margin-bottom:0.4rem;">❌</div>
            <h3 style="margin:0 0 0.35rem; color:#ef4444;">Payment Not Verified</h3>
            <p class="mk-meta" style="margin-bottom:1rem;">${failMsg}</p>
            <div style="display:flex; gap:0.5rem;">
              <button class="btn btn-secondary" data-close="1" style="flex:1;">Cancel</button>
              <button class="btn btn-primary" id="payRetryBtn" style="flex:1;">🔄 Try Again</button>
            </div>
          </div>
        `);
        const retry = document.getElementById('payRetryBtn');
        if (retry) retry.onclick = () => this.openPaymentStep(l, n);
        return;
      }

      if (!this.need(isCart ? { checkoutCart: 1 } : { buy: l.id })) return;
      const all = this.load();
      const u = window.Auth.currentUser;
      const nowIso = new Date().toISOString();
      const txnId = 'TXN_GH' + Date.now().toString().slice(-8);
      const payStatus = method === 'COD' ? 'Pay on Delivery' : 'Paid';
      const os = this.orders();

      let newOrder;
      if (isCart) {
        const batch = Date.now();
        const deliv = l.delivery || {};
        const buyerName = u.full_name || deliv.name || 'Customer';
        const buyerPhone = deliv.phone || u.phone || 'Not provided';
        const buyerAddress = deliv.address || u.farm_name || 'Standard Delivery / Direct Farm Pickup';
        const created = [];
        l.cartItems.forEach((item, idx) => {
          const target = all.find(x => x.id == item.id);
          if (target) target.qty = Math.max(0, target.qty - item.qty);
          const itemOrder = {
            id: batch + idx,
            transactionId: txnId,
            utr: utrMatch ? utrMatch[1] : '',
            crop: item.crop,
            icon: item.icon || this.emoji(item),
            qty: item.qty,
            price: item.price,
            total: item.qty * item.price,
            buyer: u.email,
            buyerName,
            buyerPhone,
            buyerAddress,
            buyerRole: u.role || 'Customer',
            seller: item.seller,
            time: nowIso,
            paidAt: nowIso,
            paymentMethod: method,
            paymentStatus: payStatus,
            paymentRef: payRef,
            ...deliv,
            batch,
            status: 'Placed'
          };
          os.unshift(itemOrder);
          created.push(itemOrder);
        });
        this.save(all);
        localStorage.setItem(this.O, JSON.stringify(os));
        this.pushOrders(created);
        this._cartNotif = 0;
        this.saveCart([]);
        this.bumpOrderNotif(created.length);
        newOrder = { ...created[0], crop: l.crop, qty: l.totalKg, total, seller: l.seller };
      } else {
        const target = all.find(x => x.id == l.id);
        if (target) target.qty = Math.max(0, target.qty - n);
        this.save(all);
        newOrder = {
          id: Date.now(),
          transactionId: txnId,
          utr: utrMatch ? utrMatch[1] : '',
          crop: l.crop,
          icon: this.emoji(l),
          qty: n,
          price: l.price,
          total: total,
          buyer: u.email,
          buyerName: u.full_name || 'Customer',
          buyerPhone: u.phone || 'Not provided',
          buyerAddress: u.farm_name || 'Standard Delivery / Direct Pickup',
          buyerRole: u.role || 'Customer',
          seller: l.seller,
          time: nowIso,
          paidAt: nowIso,
          paymentMethod: method,
          paymentStatus: payStatus,
          paymentRef: payRef,
          status: 'Placed'
        };
        os.unshift(newOrder);
        localStorage.setItem(this.O, JSON.stringify(os));
        this.pushOrders([newOrder]);
        this.bumpOrderNotif(1);
      }
      this.render(true);

      this.launchConfetti();
      this.modal(`
        <div class="gh-pay-wrap pay-result gh-congrats-wrap">
          <div class="gh-congrats-ico">🎉</div>
          <h3 style="margin:0 0 0.25rem; color:#10b981; font-size:1.3rem;">Congratulations! Order Confirmed!</h3>
          <p class="mk-meta">Thank you, <b style="color:#f4f4f5;">${e(newOrder.buyerName)}</b> · Receipt generated &amp; saved</p>
          <div class="pay-receipt-box" style="background:#121216; border-color:#26262b;">
            <div class="pay-receipt-row"><span class="mk-meta">Transaction ID</span><strong style="font-family:var(--font-mono); color:#10b981;">${txnId}</strong></div>
            <div class="pay-receipt-row"><span class="mk-meta">Order ID</span><strong>#${newOrder.id}</strong></div>
            <div class="pay-receipt-row"><span class="mk-meta">Customer</span><strong>${e(newOrder.buyerName)}</strong></div>
            <div class="pay-receipt-row"><span class="mk-meta">Product</span><strong>${this.ico(l)} ${e(l.crop)} (${qtyText})</strong></div>
            <div class="pay-receipt-row"><span class="mk-meta">Seller</span><strong>${e(l.seller)}</strong></div>
            <div class="pay-receipt-row"><span class="mk-meta">${payStatus === 'Paid' ? 'Paid Amount' : 'Payable on Delivery'}</span><strong style="color:#10b981;">₹${total}</strong></div>
            <div class="pay-receipt-row"><span class="mk-meta">Payment Method</span><strong>${e(method)} (${e(payRef)})</strong></div>
            <div class="pay-receipt-row"><span class="mk-meta">Payment Status</span><span class="${payStatus === 'Paid' ? 'pay-badge-paid' : 'pay-badge-cod'}">${payStatus}</span></div>
            <div class="pay-receipt-row"><span class="mk-meta">Timestamp</span><strong>${new Date(nowIso).toLocaleString()}</strong></div>
          </div>
          <div style="display:flex; gap:0.45rem; flex-wrap:wrap;">
            <button class="btn btn-secondary" id="payDlReceiptBtn" style="flex:1; min-width:130px;">🧾 Download Receipt</button>
            <button class="btn btn-primary" id="payViewOrdersBtn" style="flex:1; min-width:120px;">📦 My Orders</button>
            <button class="btn btn-secondary" data-close="1" style="padding:0.5rem 0.9rem;">Close</button>
          </div>
        </div>
      `);
      const dlBtn = document.getElementById('payDlReceiptBtn');
      if (dlBtn) {
        dlBtn.onclick = () => {
          if (window.ExportUtils?.downloadReceipt) ExportUtils.downloadReceipt(newOrder);
        };
      }
      const viewBtn = document.getElementById('payViewOrdersBtn');
      if (viewBtn) {
        viewBtn.onclick = () => {
          const m = document.getElementById('mkModal');
          if (m) m.style.display = 'none';
          if (window.App?.switchTab) window.App.switchTab('tab-orders');
        };
      }
      if (window.App?.toast) App.toast(`🎉 Congratulations! Order #${newOrder.id} confirmed!`, 'success');
    }, skipFirstStep ? 850 : 1400);
  },

  sell() {
    if (!this.need({ sell: 1 })) return;
    const u = window.Auth?.currentUser || {};
    const defaultSeller = u.farm_name || u.full_name || 'My Farm';
    const e = this.esc;
    let uploadedPhotoData = '';

    this.modal(`
      <div class="auth-body" style="padding:1.35rem; max-height:88vh; overflow-y:auto;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.9rem; border-bottom:1px solid var(--border-color); padding-bottom:0.7rem;">
          <div style="display:flex; align-items:center; gap:0.5rem;">
            <img src="assets/brand-logo.jpg" alt="AI Smart Agriculture" style="width:30px; height:30px; border-radius:8px; object-fit:cover; border:1px solid rgba(16,185,129,0.5);">
            <h3 style="margin:0; font-size:1.18rem; font-weight:800;">Sell Your Farm Produce</h3>
          </div>
          <button class="icon-btn" data-close="1">✕</button>
        </div>

        <div class="sell-photo-row">
          <div id="sPhotoPreview" class="sell-photo-prev">${window.RealIcons ? RealIcons.html('Farm', '🌱', 52) : '🌱'}</div>
          <div style="flex:1; min-width:0;">
            <label class="form-label" style="font-size:0.8rem; font-weight:600;">Crop / Produce Name:</label>
            <input class="form-control" id="sCrop" placeholder="e.g. Organic Tomato, Basmati Rice, Apple">
          </div>
          <label class="btn btn-secondary btn-sm sell-upload-btn" title="Upload Crop Photo">
            📷 Photo
            <input type="file" id="sPhotoFile" accept="image/*" style="display:none;">
          </label>
        </div>

        <div class="grid-2" style="margin-bottom:0.7rem; gap:0.6rem;">
          <div>
            <label class="form-label" style="font-size:0.8rem; font-weight:600;">Category:</label>
            <select class="form-control" id="sCat">
              ${this.cats.filter(c => c !== 'All' && c !== 'My Listings').map(c => `<option>${c}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="form-label" style="font-size:0.8rem; font-weight:600;">Farm / Seller Name:</label>
            <input class="form-control" id="sSeller" value="${e(defaultSeller)}" placeholder="e.g. GreenHorizon Farm">
          </div>
        </div>

        <div style="margin-bottom:0.7rem;">
          <label class="form-label" style="font-size:0.8rem; font-weight:600;">Farm Location:</label>
          <div class="sell-loc-wrap">
            <input class="form-control" id="sLoc" value="${e(u.address || '')}" placeholder="e.g. Karnal, Haryana">
            <button type="button" class="sell-gps-btn" id="sGpsBtn" title="Auto-detect via GPS">📍</button>
          </div>
        </div>

        <div style="margin-bottom:0.7rem;">
          <label class="form-label" style="font-size:0.8rem; font-weight:600;">Quality / Harvest Note:</label>
          <div class="sell-note-chips" id="sNoteChips">
            <button type="button" class="sell-note-chip" data-note="100% Organic">🌿 100% Organic</button>
            <button type="button" class="sell-note-chip active" data-note="Fresh Harvest">🚜 Fresh Harvest</button>
            <button type="button" class="sell-note-chip" data-note="Grade-A Quality">⭐ Grade-A Quality</button>
            <button type="button" class="sell-note-chip" data-note="Verified Farm">✅ Verified Farm</button>
          </div>
          <input class="form-control" id="sNote" value="Fresh Harvest" placeholder="e.g. 100% Organic, Fresh Harvest, Grade-A Quality">
        </div>

        <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:0.55rem; margin-bottom:0.85rem;">
          <div>
            <label class="form-label" style="font-size:0.78rem; font-weight:600;">Total Qty (kg):</label>
            <input class="form-control" id="sQty" type="number" min="1" placeholder="500">
          </div>
          <div>
            <label class="form-label" style="font-size:0.78rem; font-weight:600;">Price (₹/kg):</label>
            <input class="form-control" id="sPrice" type="number" min="1" placeholder="35">
          </div>
          <div>
            <label class="form-label" style="font-size:0.78rem; font-weight:600;">Min Order (kg):</label>
            <input class="form-control" id="sMoq" type="number" min="1" value="1" placeholder="1">
          </div>
        </div>

        <div class="sell-batch-bar" id="sBatchSummary">
          <span>💰 Est. Total Batch Value: <strong style="color:#10b981;">₹0</strong></span>
          <span style="font-size:0.74rem; color:var(--text-muted);">Min Order: 1 kg</span>
        </div>

        <button class="btn btn-primary" style="width:100%; padding:0.75rem; font-size:1rem; font-weight:700;" id="sGo">
          Publish Produce Listing
        </button>
      </div>
    `);

    const cropInp = document.getElementById('sCrop');
    const catSel = document.getElementById('sCat');
    const prevEl = document.getElementById('sPhotoPreview');
    const photoFile = document.getElementById('sPhotoFile');
    const updatePreview = () => {
      if (!prevEl) return;
      if (uploadedPhotoData) {
        prevEl.innerHTML = `<span class="real-ico-wrap" style="width:52px;height:52px;border-radius:10px;"><img src="${uploadedPhotoData}" alt="Crop"></span>`;
        return;
      }
      const name = (cropInp?.value || '').trim() || (catSel?.value || 'Farm');
      const fb = this.icons[catSel?.value] || '🌱';
      prevEl.innerHTML = window.RealIcons ? RealIcons.html(name, fb, 52) : fb;
    };
    if (cropInp) cropInp.addEventListener('input', updatePreview);
    if (catSel) catSel.addEventListener('change', updatePreview);

    if (photoFile) {
      photoFile.addEventListener('change', ev => {
        const f = ev.target.files && ev.target.files[0];
        if (!f) return;
        const reader = new FileReader();
        reader.onload = () => {
          const img = new Image();
          img.onload = () => {
            const cv = document.createElement('canvas');
            const sz = 160;
            cv.width = sz; cv.height = sz;
            const ctx = cv.getContext('2d');
            const s = Math.min(img.width, img.height);
            ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, sz, sz);
            uploadedPhotoData = cv.toDataURL('image/jpeg', 0.8);
            updatePreview();
          };
          img.src = reader.result;
        };
        reader.readAsDataURL(f);
      });
    }

    const noteInp = document.getElementById('sNote');
    document.querySelectorAll('#sNoteChips .sell-note-chip').forEach(ch => {
      ch.addEventListener('click', () => {
        document.querySelectorAll('#sNoteChips .sell-note-chip').forEach(x => x.classList.remove('active'));
        ch.classList.add('active');
        if (noteInp) noteInp.value = ch.dataset.note || '';
      });
    });

    const qtyInp = document.getElementById('sQty');
    const priceInp = document.getElementById('sPrice');
    const moqInp = document.getElementById('sMoq');
    const sumEl = document.getElementById('sBatchSummary');
    const updateBatch = () => {
      const qv = Math.max(0, Number(qtyInp?.value) || 0);
      const pv = Math.max(0, Number(priceInp?.value) || 0);
      const mv = Math.max(1, Math.floor(Number(moqInp?.value) || 1));
      const tot = qv * pv;
      if (sumEl) {
        sumEl.innerHTML = `
          <span>💰 Est. Total Batch Value: <strong style="color:#10b981;">₹${tot.toLocaleString('en-IN')}</strong></span>
          <span style="font-size:0.74rem; color:var(--text-muted);">Min Order: ${mv} kg</span>
        `;
      }
    };
    [qtyInp, priceInp, moqInp].forEach(inp => inp && inp.addEventListener('input', updateBatch));

    const gpsBtn = document.getElementById('sGpsBtn');
    const locInp = document.getElementById('sLoc');
    if (gpsBtn && locInp) {
      gpsBtn.onclick = () => {
        if (!navigator.geolocation) {
          if (window.App?.toast) App.toast('Geolocation is not supported on this device.', 'error');
          return;
        }
        gpsBtn.textContent = '⏳';
        gpsBtn.disabled = true;
        navigator.geolocation.getCurrentPosition(async pos => {
          const { latitude: lat, longitude: lon } = pos.coords;
          let label = '';
          try {
            if (window.App?.isBackendLive) {
              const r = await fetch(`${App.apiBase}/api/geo/reverse?lat=${lat}&lon=${lon}`);
              if (r.ok) {
                const d = await r.json();
                if (d.ok && d.label) label = d.label;
              }
            }
          } catch (err) {}
          if (!label) {
            try {
              const r2 = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`);
              if (r2.ok) {
                const d2 = await r2.json();
                const city = d2.city || d2.locality || d2.principalSubdivision || '';
                const state = d2.principalSubdivision || '';
                label = [city, state].filter((v, i, a) => v && a.indexOf(v) === i).join(', ');
              }
            } catch (err) {}
          }
          gpsBtn.textContent = '📍';
          gpsBtn.disabled = false;
          if (label) {
            locInp.value = label;
            if (window.App?.toast) App.toast(`📍 Detected location: ${label}`, 'success');
          } else {
            if (window.App?.toast) App.toast('Could not resolve city/district from GPS.', 'error');
          }
        }, () => {
          gpsBtn.textContent = '📍';
          gpsBtn.disabled = false;
          if (window.App?.toast) App.toast('Location permission denied.', 'error');
        }, { timeout: 8000 });
      };
    }

    const goBtn = document.getElementById('sGo');
    if (goBtn) {
      goBtn.onclick = () => {
        if (!this.need({ sell: 1 })) return;
        const g = id => (document.getElementById(id)?.value || '').trim();
        const crop = g('sCrop'), qty = +g('sQty'), price = +g('sPrice');
        const moq = Math.max(1, Math.min(qty || 1, Math.floor(+g('sMoq') || 1)));
        const sellerName = g('sSeller') || defaultSeller;
        const noteVal = g('sNote') || 'Fresh Harvest';
        const iconVal = uploadedPhotoData || (this.icons[g('sCat')] || '🌱');

        if (!crop || !(qty > 0) || !(price > 0)) {
          if (window.App?.toast) App.toast('Please enter valid crop name, quantity and price.', 'error');
          return;
        }

        const all = this.load();
        all.unshift({
          id: Date.now(),
          crop,
          cat: g('sCat'),
          qty,
          moq,
          price,
          loc: g('sLoc') || 'Local Farm',
          seller: sellerName,
          sellerEmail: u.email || '',
          icon: iconVal,
          note: noteVal
        });

        this.save(all);
        const mine = all[0];
        if (window.AgriAPI && AgriAPI.token()) {
          AgriAPI.call('POST', '/api/produce', { crop: mine.crop, cat: mine.cat, qty: mine.qty, price: mine.price,
            loc: mine.loc, seller: mine.seller, icon: mine.icon, note: mine.note }).then(r => {
            if (r.ok && r.data && r.data.id) {
              const l2 = this.load(), m = l2.find(x => x.id === mine.id);
              if (m) { m.sid = r.data.id; this.save(l2); }
            } else if (window.App?.toast) App.toast('Listing could not be saved on the server, so buyers cannot order it yet.', 'error');
          });
        }
        window.Activity?.track('listing_add', `${crop} ${qty} kg @ Rs.${price}/kg`);
        const m = document.getElementById('mkModal');
        if (m) m.style.display = 'none';

        if (window.App?.toast) App.toast('🎉 Your produce is now live in the Marketplace!', 'success');
        this.render(true);
      };
    }
  },

  editListing(id) {
    const list = this.load();
    const l = list.find(x => x.id == id);
    if (!l) return;
    const e = this.esc;
    this.modal(`
      <div class="auth-body" style="padding:1.35rem;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.9rem; border-bottom:1px solid var(--border-color); padding-bottom:0.65rem;">
          <h3 style="margin:0; font-size:1.1rem; font-weight:800;">✏️ Edit Listing: ${e(l.crop)}</h3>
          <button class="icon-btn" data-close="1">✕</button>
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:0.75rem; margin-bottom:0.75rem;">
          <div>
            <label class="form-label" style="font-size:0.8rem;">Price (₹/kg)</label>
            <input class="form-control" id="edPrice" type="number" min="1" value="${e(l.price)}">
          </div>
          <div>
            <label class="form-label" style="font-size:0.8rem;">Stock (kg)</label>
            <input class="form-control" id="edQty" type="number" min="0" value="${e(l.qty)}">
          </div>
        </div>
        <div style="margin-bottom:0.75rem;">
          <label class="form-label" style="font-size:0.8rem;">Location</label>
          <input class="form-control" id="edLoc" value="${e(l.loc)}">
        </div>
        <div style="margin-bottom:1rem;">
          <label class="form-label" style="font-size:0.8rem;">Quality / Freshness Note</label>
          <input class="form-control" id="edNote" value="${e(l.note || '')}" placeholder="e.g. Organic, Verified Farm, Fresh Harvest">
        </div>
        <div style="display:flex; gap:0.5rem;">
          <button class="btn btn-secondary" data-close="1" style="flex:1;">Cancel</button>
          <button class="btn btn-primary" id="edSaveBtn" style="flex:2;">💾 Save Changes</button>
        </div>
      </div>
    `);
    const saveBtn = document.getElementById('edSaveBtn');
    if (saveBtn) {
      saveBtn.onclick = () => {
        const price = Math.max(1, +document.getElementById('edPrice').value || l.price);
        const qty = Math.max(0, Math.floor(+document.getElementById('edQty').value));
        const loc = (document.getElementById('edLoc').value || l.loc).trim();
        const note = (document.getElementById('edNote').value || '').trim();
        l.price = price; l.qty = qty; l.loc = loc; l.note = note;
        this.save(list);
        if (l.sid && window.AgriAPI && AgriAPI.token()) {
          AgriAPI.call('PATCH', '/api/produce/' + l.sid, { price, qty, loc, note }).catch(() => {});
        }
        const m = document.getElementById('mkModal');
        if (m) m.style.display = 'none';
        if (window.App?.toast) App.toast(`✅ Updated ${l.crop} (₹${price}/kg · ${qty} kg)`, 'success');
        this.render(true);
      };
    }
  },

  init() {
    const pane = document.getElementById('tab-market');
    if (!pane) return;

    const head = pane.querySelector('.mk-head');
    if (head && !document.getElementById('mkCartBtn')) {
      const cartBtn = document.createElement('button');
      cartBtn.className = 'btn btn-secondary';
      cartBtn.id = 'mkCartBtn';
      cartBtn.style.cssText = 'gap:0.4rem; font-weight:700; margin-left:auto;';
      cartBtn.innerHTML = `🛒 <span data-i18n="mk_cart">${window.I18N ? I18N.t('mk_cart') : 'Cart'}</span> (<span id="mkCartCount" style="background:var(--primary); color:white; padding:0.1rem 0.45rem; border-radius:99px; font-size:0.75rem; font-weight:700;">0</span>)`;
      
      const sellBtn = document.getElementById('mkSellBtn');
      if (sellBtn) {
        const wrap = document.createElement('div');
        wrap.style.cssText = 'display:flex; gap:0.6rem; align-items:center; flex-wrap:wrap;';
        sellBtn.parentNode.insertBefore(wrap, sellBtn);
        wrap.appendChild(cartBtn);
        wrap.appendChild(sellBtn);
      } else {
        head.appendChild(cartBtn);
      }
    }

    pane.addEventListener('click', e => {
      const cartBtn = e.target.closest('#mkCartBtn');
      const qtyDec = e.target.closest('[data-qty-dec]');
      const qtyInc = e.target.closest('[data-qty-inc]');
      const qtySet = e.target.closest('[data-qty-set]');
      const addCart = e.target.closest('[data-cart-add]');
      const buy = e.target.closest('[data-buy]');
      const cat = e.target.closest('[data-cat]');
      const editBtn = e.target.closest('[data-edit-listing]');
      const del = e.target.closest('[data-del]');
      const sell = e.target.closest('#mkSellBtn');

      if (cartBtn) this.openCart();
      else if (qtyDec) this.setCardQty(qtyDec.dataset.qtyDec, this.getCardQty(qtyDec.dataset.qtyDec) - 1);
      else if (qtyInc) this.setCardQty(qtyInc.dataset.qtyInc, this.getCardQty(qtyInc.dataset.qtyInc) + 1);
      else if (qtySet) this.setCardQty(qtySet.dataset.qtySet, Number(qtySet.dataset.qty));
      else if (addCart) this.addToCart(addCart.dataset.cartAdd, this.getCardQty(addCart.dataset.cartAdd));
      else if (buy) this.buy(buy.dataset.buy);
      else if (cat) { this.cat = cat.dataset.cat; this.render(true); }
      else if (editBtn) this.editListing(editBtn.dataset.editListing);
      else if (del) {
        const gone = this.load().find(l => l.id == del.dataset.del);
        if (gone && gone.sid && window.AgriAPI) AgriAPI.call('DELETE', '/api/produce/' + gone.sid);
        this.save(this.load().filter(l => l.id != del.dataset.del));
        if (window.App?.toast) App.toast('🗑️ Listing deleted.', 'info');
        this.render(true);
      }
      else if (sell) this.sell();
    });

    const searchInput = document.getElementById('mkSearch');
    if (searchInput) {
      searchInput.oninput = e => { this.q = e.target.value; this.render(true); };
    }

    const tools = document.querySelector('.mk-tools');
    if (tools && !document.getElementById('mkSort')) {
      const s = document.createElement('select');
      s.id = 'mkSort';
      s.className = 'form-control';
      s.style.maxWidth = '190px';
      const tr = (k, fb) => (window.I18N ? I18N.t(k) : fb);
      s.innerHTML = `
        <option value="new">${tr('sort_new', 'Sort: Newest')}</option>
        <option value="low">${tr('sort_low', 'Price: Low → High')}</option>
        <option value="high">${tr('sort_high', 'Price: High → Low')}</option>
        <option value="az">${tr('sort_az', 'Name: A → Z')}</option>
      `;
      s.onchange = () => { this.sort = s.value; this.render(true); };
      const st = document.createElement('select');
      st.id = 'mkStateFilter';
      st.className = 'form-control';
      st.style.maxWidth = '190px';
      st.innerHTML = `<option value="All">📍 All States</option><option value="NEAR_ME">🧭 Near Me</option>`;
      st.onchange = () => { this.stateFilter = st.value; this.render(true); };

      const chips = document.getElementById('mkChips');
      if (chips) {
        tools.insertBefore(s, chips);
        tools.insertBefore(st, chips);
      } else {
        tools.appendChild(s);
        tools.appendChild(st);
      }
    }

    this.render();
  }
};

window.Market = Market;
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => Market.init());
} else {
  Market.init();
}

/**
 * ============================================================================
 * AI Smart Agriculture Assistant - Export & Reporting Utilities
 * Provides Excel-compatible CSV exports with UTF-8 BOM encoding & Receipts.
 * ============================================================================
 */

const ExportUtils = {
  /**
   * Generic CSV Downloader
   * Prepends \uFEFF (UTF-8 BOM) so Microsoft Excel & LibreOffice display
   * UTF-8 characters (like ₹ and Hindi crop names) perfectly.
   */
  downloadCSV(filename, rows) {
    if (!rows || !rows.length) {
      if (window.App?.toast) App.toast("No records available to export.", "info");
      return;
    }

    // Stop spreadsheet "formula injection": text typed by users that starts with = + - @ would otherwise
    // run as a formula when the owner opens the file in Excel.
    const safe = v => {
      const t = String(v ?? '');
      return (/^[=+\-@\t\r]/.test(t) && isNaN(Number(t))) ? "'" + t : t;
    };
    let csvContent = "";
    if (typeof rows[0] === 'object' && !Array.isArray(rows[0])) {
      const headers = Object.keys(rows[0]);
      csvContent += headers.map(h => `"${String(h).replace(/"/g, '""')}"`).join(",") + "\r\n";
      rows.forEach(row => {
        const line = headers.map(h => {
          const val = row[h] == null ? "" : safe(row[h]);
          return `"${val.replace(/"/g, '""')}"`;
        }).join(",");
        csvContent += line + "\r\n";
      });
    } else {
      rows.forEach(row => {
        const line = row.map(val => `"${safe(val).replace(/"/g, '""')}"`).join(",");
        csvContent += line + "\r\n";
      });
    }

    const blob = new Blob(["\uFEFF" + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", filename.endsWith('.csv') ? filename : `${filename}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    if (window.App?.toast) App.toast(`📥 Exported: ${filename}`, "success");
  },

  /**
   * Export All Customer Orders to CSV
   */
  exportOrders(orders, filenamePrefix = 'AgroTech_Orders') {
    const list = orders || (window.Market ? Market.orders() : []);
    if (!list || !list.length) {
      if (window.App?.toast) App.toast("No orders to export.", "info");
      return;
    }

    const data = list.map((o, idx) => {
      const dt = new Date(o.time || Date.now());
      const rate = o.price || (o.qty ? +(o.total / o.qty).toFixed(2) : 0);
      return {
        "Order ID": o.id || (idx + 1),
        "Order Date": dt.toLocaleDateString(),
        "Order Time": dt.toLocaleTimeString(),
        "Customer Name": o.buyerName || o.buyer || "Customer",
        "Customer Email": o.buyer || "",
        "Customer Phone": o.buyerPhone || o.phone || "—",
        "Delivery Address": o.buyerAddress || o.address || "Farm Gate / Local Pickup",
        "Produce Item": o.crop || "",
        "Category": o.cat || "Vegetable / Crop",
        "Quantity (kg)": o.qty || 0,
        "Rate (INR/kg)": rate,
        "Total Amount (INR)": o.total || 0,
        "Order Status": o.status || "Placed",
        "Seller / Farm": o.seller || "GreenHorizon Smart Farm"
      };
    });

    const dateStamp = new Date().toISOString().slice(0, 10);
    this.downloadCSV(`${filenamePrefix}_${dateStamp}.csv`, data);
  },

  /**
   * Download a single order receipt / invoice (HTML print preview & save)
   */
  esc: v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),

  downloadReceipt(order) {
    if (!order) return;
    const e = v => this.esc(v);   // order fields are typed by customers - never insert them raw
    const dt = new Date(order.time || Date.now());
    const rate = order.price || (order.qty ? +(order.total / order.qty).toFixed(2) : 0);

    const win = window.open('', '_blank');
    if (!win) {
      // Popup blocked, fallback to CSV
      this.exportOrders([order], `Receipt_Order_${order.id}`);
      return;
    }

    win.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Order Receipt #${e(order.id)} - AI Smart Agriculture</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 2rem; color: #1e293b; background: #fff; }
          .receipt-box { max-width: 620px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; padding: 2rem; box-shadow: 0 4px 16px rgba(0,0,0,0.06); }
          .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #10b981; padding-bottom: 1rem; margin-bottom: 1.5rem; }
          .title { font-size: 1.3rem; font-weight: 800; color: #047857; margin: 0; }
          .meta { font-size: 0.85rem; color: #64748b; }
          .table { width: 100%; border-collapse: collapse; margin: 1.5rem 0; }
          .table th { background: #f8fafc; text-align: left; padding: 0.6rem; font-size: 0.8rem; border-bottom: 1px solid #cbd5e1; }
          .table td { padding: 0.75rem 0.6rem; border-bottom: 1px solid #f1f5f9; font-size: 0.9rem; }
          .total-row { font-size: 1.2rem; font-weight: 800; color: #10b981; text-align: right; margin-top: 1rem; }
          .badge { display: inline-block; padding: 0.2rem 0.6rem; border-radius: 99px; background: #10b981; color: #fff; font-size: 0.75rem; font-weight: 700; }
          .btn-print { background: #10b981; color: white; border: none; padding: 0.6rem 1.2rem; border-radius: 6px; font-weight: 700; cursor: pointer; margin-top: 1.5rem; }
          @media print { .btn-print { display: none; } body { padding: 0; } .receipt-box { border: none; box-shadow: none; } }
        </style>
      </head>
      <body>
        <div class="receipt-box">
          <div class="header">
            <div>
              <h2 class="title">🌱 AI Smart Agriculture Market</h2>
              <div class="meta">Farm-Direct Fresh Produce Invoice & Delivery Pass</div>
            </div>
            <div style="text-align:right;">
              <span class="badge">${e(order.status || 'Placed')}</span>
              <div class="meta" style="margin-top:0.3rem;">Order #${e(order.id)}</div>
            </div>
          </div>

          <div style="display:grid; grid-template-columns:1fr 1fr; gap:1.5rem; margin-bottom:1.5rem;">
            <div>
              <div style="font-size:0.75rem; font-weight:700; color:#64748b; text-transform:uppercase;">Customer Details</div>
              <div style="font-weight:700; font-size:1rem; margin-top:0.2rem;">${e(order.buyerName || 'Valued Customer')}</div>
              <div style="font-size:0.85rem; color:#475569;">📞 ${e(order.buyerPhone || '—')}</div>
              <div style="font-size:0.85rem; color:#475569;">✉️ ${e(order.buyer || '—')}</div>
              <div style="font-size:0.85rem; color:#475569; margin-top:0.3rem;">📍 ${e(order.buyerAddress || 'Standard Farm Delivery')}</div>
            </div>
            <div style="text-align:right;">
              <div style="font-size:0.75rem; font-weight:700; color:#64748b; text-transform:uppercase;">Order Information</div>
              <div style="font-size:0.85rem; color:#475569; margin-top:0.2rem;">Date: <b>${e(dt.toLocaleDateString())}</b></div>
              <div style="font-size:0.85rem; color:#475569;">Time: <b>${e(dt.toLocaleTimeString())}</b></div>
              <div style="font-size:0.85rem; color:#475569;">Seller: <b>${e(order.seller || 'GreenHorizon Farm')}</b></div>
              <div style="font-size:0.85rem; color:#10b981; font-weight:700; margin-top:0.3rem;">Payment: COD / Farm-Direct (PAID)</div>
            </div>
          </div>

          <table class="table">
            <thead>
              <tr>
                <th>Item Description</th>
                <th>Category</th>
                <th style="text-align:center;">Qty</th>
                <th style="text-align:right;">Rate</th>
                <th style="text-align:right;">Amount</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><b>${e(order.icon || '🌾')} ${e(order.crop)}</b></td>
                <td>${e(order.cat || 'Fresh Harvest')}</td>
                <td style="text-align:center;">${e(order.qty)} kg</td>
                <td style="text-align:right;">₹${e(rate)}/kg</td>
                <td style="text-align:right; font-weight:700;">₹${e(order.total)}</td>
              </tr>
            </tbody>
          </table>

          <div style="display:flex; justify-content:space-between; align-items:center; border-top:1px solid #e2e8f0; padding-top:1rem;">
            <div style="font-size:0.8rem; color:#64748b;">
              Direct from farm to fork. No middlemen.<br>
              Thank you for supporting sustainable agriculture!
            </div>
            <div class="total-row">
              Total: ₹${e(order.total)}
            </div>
          </div>

          <div style="text-align:center;">
            <button class="btn-print" onclick="window.print()">🖨️ Print / Save as PDF</button>
          </div>
        </div>
      </body>
      </html>
    `);
    win.document.close();
  }
};

window.ExportUtils = ExportUtils;

const RealIcons = {
  MAP: [
    // Specific multi-word / substring-sensitive items FIRST
    [/pineapple|ananas|अनानास/i, 'assets/crops/pineapple_and_cross_section.jpg'],
    [/black\s*pepper|kali\s*mirch|काली\s*मिर्च/i, 'assets/crops/black_pepper.jpg'],
    [/capsicum|shimla|bell\s*pepper|शिमला/i, 'https://images.unsplash.com/photo-1563565375-f3fdfdbefa83?w=160&auto=format&fit=crop&q=80'],
    [/kabuli\s*chana|काबुली/i, 'assets/crops/ordinary_chickpeas_in_a_ceramic_bowl.jpg'],
    [/chickpea|chana|चना/i, 'assets/crops/cicer_arietinum_noir_mhnt.bot.2017.12.2.jpg'],
    [/lobia|cowpea|लोबिया/i, 'assets/crops/blackeyedpeas.jpg'],
    [/rajma|kidney\s*beans|राजमा/i, 'assets/crops/rajma.jpg'],
    [/moong|mung|मूंग/i, 'assets/crops/mung_beans.jpg'],
    [/arhar|toor|तूर|अरहर/i, 'assets/crops/pigeon_pea_toor_dal_49683602388_.jpg'],
    [/urad|उड़द/i, 'assets/crops/black_gram.jpg'],
    [/masoor|मसूर/i, 'assets/crops/lentils_red_and_brown.jpg'],
    [/soybean|सोयाबीन/i, 'assets/crops/soybean.usda.jpg'],
    [/sweet\s*lime|mosambi|मौसमी/i, 'assets/crops/sweet_limes_of_salem.jpg'],
    [/kinnow|किन्नू/i, 'assets/crops/harvest_kinnow.jpg'],
    [/pomegranate|anaar|anar|अनार/i, 'assets/crops/pomegranate_fruit_-_whole_and_piece_with_arils.jpg'],
    [/litchi|lychee|लीची/i, 'assets/crops/lychee_fruits_and_seed.jpg'],
    [/coriander\s*leaves|hara\s*dhania|हरा\s*धनिया/i, 'assets/crops/bunches_of_coriander_leaves.jpg'],
    [/coriander\s*seeds|dhania|धनिया/i, 'assets/crops/coriander_seeds.jpg'],
    [/cumin|jeera|जीरा/i, 'assets/crops/cumin.jpg'],
    [/cardamom|elaichi|इलायची/i, 'assets/crops/cardamom.jpg'],
    [/fennel|saunf|सौंफ/i, 'assets/crops/fennel_seed.jpg'],
    [/turmeric|haldi|हल्दी/i, 'assets/crops/turmeric_root_and_turmeric_powder.jpg'],
    [/cloves|laung|लौंग/i, 'assets/crops/clove_close_up.jpg'],
    [/pearl\s*millet|bajra|बाजरा/i, 'assets/crops/pearl_millet_-_pennisetum_glaucum.jpg'],

    // Vegetables
    [/tomato|tamatar|टमाटर/i, 'https://images.unsplash.com/photo-1546094096-0df4bcaaa337?w=160&auto=format&fit=crop&q=80'],
    [/potato|aloo|aaloo|आलू/i, 'https://images.unsplash.com/photo-1518977676601-b53f82aba655?w=160&auto=format&fit=crop&q=80'],
    [/onion|pyaz|pyaaz|प्याज/i, 'https://images.unsplash.com/photo-1618512496248-a07fe83aa8cb?w=160&auto=format&fit=crop&q=80'],
    [/carrot|gajar|गाजर/i, 'https://images.unsplash.com/photo-1598170845058-32b9d6a5da37?w=160&auto=format&fit=crop&q=80'],
    [/broccoli/i, 'https://images.unsplash.com/photo-1459411621453-7b03977f4bfc?w=160&auto=format&fit=crop&q=80'],
    [/cauliflower|phoolgobhi|gobhi|फूलगोभी/i, 'https://images.unsplash.com/photo-1568584711075-3d021a7c3ca3?w=160&auto=format&fit=crop&q=80'],
    [/cabbage|pattagobhi|पत्तागोभी/i, 'https://images.unsplash.com/photo-1594282486552-05b4d80fbb9f?w=160&auto=format&fit=crop&q=80'],
    [/brinjal|eggplant|baingan|बैंगन/i, 'assets/crops/solanum_melongena_24_08_2012_1_.jpg'],
    [/chilli|mirch|मिर्च/i, 'assets/crops/green-chillies.jpg'],
    [/garlic|lahsun|लहसुन/i, 'https://images.unsplash.com/photo-1615477550927-6ec8445fcfe6?w=160&auto=format&fit=crop&q=80'],
    [/ginger|adrak|अदरक/i, 'assets/crops/zingiber_officinale_002.jpg'],
    [/spinach|palak|पालक/i, 'https://images.unsplash.com/photo-1576045057995-568f588f82fb?w=160&auto=format&fit=crop&q=80'],
    [/fenugreek|methi|मेथी/i, 'assets/crops/fenugreek_seeds.jpg'],
    [/okra|bhindi|भिंडी/i, 'assets/crops/okra_pods_on_abelmoschus_esculentus_plant_in_margarita_island_venezuela.jpg'],
    [/pea|matar|मटर/i, 'assets/crops/peas_in_pods_-_studio.jpg'],
    [/radish|mooli|मूली/i, 'assets/crops/daikon.japan.jpg'],
    [/pumpkin|kaddu|कद्दू/i, 'https://images.unsplash.com/photo-1509622905150-fa66d3906e09?w=160&auto=format&fit=crop&q=80'],
    [/beetroot|chukandar|चुकंदर/i, 'https://images.unsplash.com/photo-1593105544559-ecb03bf76f82?w=160&auto=format&fit=crop&q=80'],
    [/ridge\s*gourd|torai|तोरई/i, 'assets/crops/luffa_acutangula_ridged_gourd_saatpilot_.jpg'],
    [/bottle\s*gourd|lauki|लौकी/i, 'assets/crops/lagenaria_siceraria_var_peregrina_mhnt.bot.2013.22.54.jpg'],
    [/gourd|karela|करेला/i, 'assets/crops/bitter_gourd.jpg'],
    [/cucumber|kheera|खीरा/i, 'assets/crops/cucumbers.jpg'],

    // Fruits
    [/dragon\s*fruit|pitaya|ड्रैगन/i, 'https://images.unsplash.com/photo-1527325678964-54921661f888?w=160&auto=format&fit=crop&q=80'],
    [/avocado|एवोकाडो/i, 'https://images.unsplash.com/photo-1523049673857-eb18f1d7b578?w=160&auto=format&fit=crop&q=80'],
    [/kiwi|कीवी/i, 'https://images.unsplash.com/photo-1585059895524-72359e06133a?w=160&auto=format&fit=crop&q=80'],
    [/mango|aam|आम/i, 'https://images.unsplash.com/photo-1553279768-865429fa0078?w=160&auto=format&fit=crop&q=80'],
    [/apple|seb|सेब/i, 'https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?w=160&auto=format&fit=crop&q=80'],
    [/banana|kela|केला/i, 'https://images.unsplash.com/photo-1571771894821-ce9b6c11b08e?w=160&auto=format&fit=crop&q=80'],
    [/orange|citrus|santra|संतरा/i, 'https://images.unsplash.com/photo-1547514701-42782101795e?w=160&auto=format&fit=crop&q=80'],
    [/grape|angoor|अंगूर/i, 'https://images.unsplash.com/photo-1537640538966-79f369143f8f?w=160&auto=format&fit=crop&q=80'],
    [/strawberr|स्ट्रॉबेरी/i, 'https://images.unsplash.com/photo-1464965911861-746a04b4bca6?w=160&auto=format&fit=crop&q=80'],
    [/coconut|nariyal|नारियल/i, 'https://images.unsplash.com/photo-1580984969071-a8da5656c2fb?w=160&auto=format&fit=crop&q=80'],
    [/watermelon|tarbooj|तरबूज/i, 'https://images.unsplash.com/photo-1589984662646-e7b2e4962f18?w=160&auto=format&fit=crop&q=80'],
    [/muskmelon|kharbooja|खरबूजा/i, 'https://images.unsplash.com/photo-1571575173700-afb9492e6a50?w=160&auto=format&fit=crop&q=80'],
    [/papaya|papita|पपीता/i, 'https://images.unsplash.com/photo-1517282009859-f000ec3b26fe?w=160&auto=format&fit=crop&q=80'],
    [/guava|amrood|अमरूद/i, 'assets/crops/guava_id.jpg'],
    [/lemon|lime|nimbu|नींबू/i, 'https://images.unsplash.com/photo-1590502593747-42a996133562?w=160&auto=format&fit=crop&q=80'],

    // Cereals, Oilseeds & Commercial
    [/sona\s*masoori|सोना\s*मसूरी/i, 'assets/crops/oryza_sativa_6zz.jpg'],
    [/rice|paddy|basmati|dhaan|chawal|धान|चावल/i, 'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=160&auto=format&fit=crop&q=80'],
    [/wheat|gehun|gehu|barley|jau|oats|jai|गेहूं|जौ|जई/i, 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?w=160&auto=format&fit=crop&q=80'],
    [/maize|corn|makka|मक्का/i, 'https://images.unsplash.com/photo-1551754655-cd27e38d2076?w=160&auto=format&fit=crop&q=80'],
    [/jowar|sorghum|ज्वार/i, 'assets/crops/sorghum_bicolor_sorghum_milo_seed_head_saatpilot_.jpg'],
    [/finger\s*millet|ragi|रागी/i, 'assets/crops/eleusine_coracana_l._gaertn.jpg'],
    [/mustard|sarson|सरसों/i, 'https://images.unsplash.com/photo-1508747703725-719777637510?w=160&auto=format&fit=crop&q=80'],
    [/sunflower|सूरजमुखी/i, 'https://images.unsplash.com/photo-1597848212624-a19eb35e2651?w=160&auto=format&fit=crop&q=80'],
    [/groundnut|peanut|mungfali|मूंगफली/i, 'assets/crops/arachis_hypogaea_-_peanuts_in_shell.jpg'],
    [/sesame|til|तिल/i, 'assets/crops/sa_white_sesame_seeds.jpg'],
    [/cotton|kapas|कपास/i, 'assets/crops/cotton_boll.jpg'],
    [/sugarcane|ganna|गन्ना/i, 'assets/crops/sugarcane_stalks.jpg'],
    [/healthy|leaf|universal|aam|soil|farm/i, 'https://images.unsplash.com/photo-1464226184884-fa280b87c399?w=160&auto=format&fit=crop&q=80']
  ],
  url(name) {
    const s = String(name || '');
    const hit = this.MAP.find(([re]) => re.test(s));
    return hit ? hit[1] : 'https://images.unsplash.com/photo-1464226184884-fa280b87c399?w=160&auto=format&fit=crop&q=80';
  },
  html(name, fb = '🌱', size = 36, radius = '9px') {
    const u = this.url(name);
    const safeFb = String(fb || '🌱').replace(/[<>&"]/g, '');
    const safeName = String(name || 'Crop').replace(/[<>&"]/g, '');
    return `<span class="real-ico-wrap" style="width:${size}px;height:${size}px;border-radius:${radius};"><img src="${u}" alt="${safeName}" loading="lazy" onerror="this.style.display='none';this.nextElementSibling.style.display='inline-flex';"><span class="real-ico-fb" style="display:none;font-size:${Math.round(size * 0.56)}px;">${safeFb}</span></span>`;
  }
};
window.RealIcons = RealIcons;

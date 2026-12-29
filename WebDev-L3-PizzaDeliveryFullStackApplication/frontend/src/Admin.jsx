import React, { useEffect, useMemo, useState } from "react";
import API from "./api";

const EMPTY_PIZZA = { name: "", description: "", image: "", price: "", category: "Vegetarian", available: true };
const EMPTY_STOCK = { name: "", category: "base", quantity: "", unit: "pieces", lowStockThreshold: 5 };
const EMPTY_COUPON = { code: "", description: "", discountType: "percentage", discountValue: 10, minimumOrder: 0, maxDiscount: 0, usageLimit: 0, expiresAt: "", active: true };
const EMPTY_AUDIO = { buttonClick:"", login:"", register:"", addToCart:"", customPizza:"", cartOpen:"", checkout:"", paymentSuccess:"", orderUpdate:"", notification:"" };
const AUDIO_LABELS = { buttonClick:"General button click", login:"Login", register:"Registration", addToCart:"Add to cart", customPizza:"Add custom pizza", cartOpen:"Open cart", checkout:"Checkout", paymentSuccess:"Payment successful", orderUpdate:"Order status updated", notification:"General notification" };
const EMPTY_SETTINGS = { audioSounds: EMPTY_AUDIO, audioVolume: 0.65, siteName: "PizzaHub", tagline: "Fresh pizza, delivered with love.", logoUrl: "", faviconUrl: "", primaryColor: "#e85d04", secondaryColor: "#242424", heroTitle: "", heroSubtitle: "", heroImage: "", contactEmail: "", contactPhone: "", address: "", aboutText: "", socialLinks: { instagram: "", facebook: "", youtube: "" }, maintenanceMode: false };

const tabs = [
  ["overview", "▦ Overview"], ["settings", "⚙ Website settings"], ["audio", "🔊 Audio manager"], ["menu", "🍕 Menu"],
  ["orders", "📦 Orders"], ["inventory", "📊 Inventory"], ["customers", "👥 Customers"],
  ["coupons", "🎟 Coupons"], ["payments", "💳 Payments"], ["analytics", "📈 Analytics"],
  ["admins", "🛡 Administrators"]
];

export default function Admin() {
  const [admin, setAdmin] = useState(() => { try { return JSON.parse(localStorage.getItem("adminUser") || "null"); } catch { return null; } });
  const [token, setToken] = useState(() => localStorage.getItem("adminToken") || "");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [tab, setTab] = useState("overview");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pizzas, setPizzas] = useState([]);
  const [orders, setOrders] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [admins, setAdmins] = useState([]);
  const [analytics, setAnalytics] = useState({});
  const [settings, setSettings] = useState(EMPTY_SETTINGS);
  const [pizza, setPizza] = useState(EMPTY_PIZZA);
  const [editingPizza, setEditingPizza] = useState("");
  const [stock, setStock] = useState(EMPTY_STOCK);
  const [coupon, setCoupon] = useState(EMPTY_COUPON);
  const [customerOrders, setCustomerOrders] = useState({});
  const [cloudName, setCloudName] = useState(() => localStorage.getItem("pizzahubCloudinaryName") || "");
  const [uploadPreset, setUploadPreset] = useState(() => localStorage.getItem("pizzahubCloudinaryPreset") || "");
  const [audioUploading, setAudioUploading] = useState("");
  const headers = { Authorization: `Bearer ${token}` };

  const request = async (fn) => {
    try { setBusy(true); setError(""); setMessage(""); await fn(); }
    catch (e) { setError(e.response?.data?.message || e.message || "Request failed"); }
    finally { setBusy(false); }
  };

  const loadAll = async () => request(async () => {
    const calls = await Promise.all([
      API.get("/admin/pizzas", { headers }),
      API.get("/admin/orders", { headers }),
      API.get("/admin/inventory", { headers }),
      API.get("/admin/settings", { headers }),
      API.get("/admin/customers", { headers }),
      API.get("/admin/coupons", { headers }),
      API.get("/admin/analytics", { headers }),
      API.get("/admin/admins", { headers })
    ]);
    setPizzas(calls[0].data); setOrders(calls[1].data); setInventory(calls[2].data);
    setSettings({ ...EMPTY_SETTINGS, ...calls[3].data, audioSounds: { ...EMPTY_AUDIO, ...(calls[3].data.audioSounds || {}) }, socialLinks: { ...EMPTY_SETTINGS.socialLinks, ...(calls[3].data.socialLinks || {}) } });
    setCustomers(calls[4].data); setCoupons(calls[5].data); setAnalytics(calls[6].data); setAdmins(calls[7].data);
  });

  useEffect(() => { if (token && admin?.role === "admin") loadAll(); }, [token]);

  const login = async (e) => {
    e.preventDefault();
    await request(async () => {
      const r = await API.post("/auth/admin-login", { email, password });
      if (r.data.user?.role !== "admin") throw new Error("Administrator access required");
      localStorage.setItem("adminToken", r.data.token);
      localStorage.setItem("adminUser", JSON.stringify(r.data.user));
      setToken(r.data.token); setAdmin(r.data.user); setPassword("");
      setMessage("Admin login successful");
    });
  };
  const logout = () => {
    localStorage.removeItem("adminToken"); localStorage.removeItem("adminUser");
    setToken(""); setAdmin(null);
  };

  const savePizza = (e) => { e.preventDefault(); request(async () => {
    const data = { ...pizza, price: Number(pizza.price) };
    if (editingPizza) await API.put(`/admin/pizzas/${editingPizza}`, data, { headers });
    else await API.post("/admin/pizzas", data, { headers });
    setPizza(EMPTY_PIZZA); setEditingPizza(""); setMessage("Pizza saved"); await loadAll();
  }); };
  const saveStock = (e) => { e.preventDefault(); request(async () => {
    await API.post("/admin/inventory", { ...stock, quantity: Number(stock.quantity), lowStockThreshold: Number(stock.lowStockThreshold) }, { headers });
    setStock(EMPTY_STOCK); setMessage("Stock saved"); await loadAll();
  }); };
  const saveSettings = (e) => { e.preventDefault(); request(async () => {
    const r = await API.put("/admin/settings", settings, { headers });
    setSettings({ ...EMPTY_SETTINGS, ...r.data.settings, audioSounds: { ...EMPTY_AUDIO, ...(r.data.settings.audioSounds || {}) } }); setMessage("Website settings saved");
  }); };
  const uploadAudio = async (key, file) => {
    if (!file) return;
    if (!cloudName.trim() || !uploadPreset.trim()) {
      setError("Enter your Cloudinary cloud name and unsigned upload preset first.");
      return;
    }
    if (!file.type.startsWith("audio/")) {
      setError("Please choose an audio file (MP3, WAV, OGG, etc.).");
      return;
    }
    try {
      setAudioUploading(key); setError(""); setMessage("");
      localStorage.setItem("pizzahubCloudinaryName", cloudName.trim());
      localStorage.setItem("pizzahubCloudinaryPreset", uploadPreset.trim());
      const body = new FormData();
      body.append("file", file);
      body.append("upload_preset", uploadPreset.trim());
      body.append("folder", "pizzahub/audio");
      const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName.trim()}/video/upload`, { method: "POST", body });
      const data = await response.json();
      if (!response.ok || !data.secure_url) throw new Error(data.error?.message || "Audio upload failed.");
      setSettings(old => ({ ...old, audioSounds: { ...EMPTY_AUDIO, ...(old.audioSounds || {}), [key]: data.secure_url } }));
      setMessage(`${AUDIO_LABELS[key]} audio uploaded. Save audio settings to publish it.`);
    } catch (e) { setError(e.message || "Audio upload failed."); }
    finally { setAudioUploading(""); }
  };
  const saveAudioSettings = () => request(async () => {
    const response = await API.put("/admin/settings", { audioSounds: settings.audioSounds || EMPTY_AUDIO, audioVolume: Number(settings.audioVolume ?? 0.65) }, { headers });
    setSettings(old => ({ ...old, ...response.data.settings, audioSounds: { ...EMPTY_AUDIO, ...(response.data.settings.audioSounds || {}) } }));
    setMessage("Audio settings saved and published.");
  });
  const previewAudio = (url) => { if (!url) return; const audio = new Audio(url); audio.volume = Number(settings.audioVolume ?? 0.65); audio.play().catch(() => setError("Preview could not play. Check the audio URL and try again.")); };

  const saveCoupon = (e) => { e.preventDefault(); request(async () => {
    await API.post("/admin/coupons", { ...coupon, expiresAt: coupon.expiresAt || null }, { headers });
    setCoupon(EMPTY_COUPON); setMessage("Coupon created"); await loadAll();
  }); };
  const updateOrder = (id, orderStatus) => request(async () => {
    await API.patch(`/admin/orders/${id}/status`, { orderStatus }, { headers }); setMessage("Order status updated"); await loadAll();
  });
  const refund = (order) => {
    if (!window.confirm(`Request a full Razorpay refund of ₹${order.totalAmount}?`)) return;
    request(async () => { await API.post(`/admin/payments/${order._id}/refund`, { reason: "Admin dashboard refund" }, { headers }); setMessage("Refund request submitted"); await loadAll(); });
  };
  const customerOrdersFor = (id) => request(async () => {
    const r = await API.get(`/admin/customers/${id}/orders`, { headers });
    setCustomerOrders(old => ({ ...old, [id]: r.data }));
  });
  const field = { width: "100%", boxSizing: "border-box", padding: 11, margin: "6px 0 13px", border: "1px solid #cbd5e1", borderRadius: 8, background: "#fff", color: "#172033", fontSize: 14 };
  const button = { border: 0, borderRadius: 8, padding: "10px 14px", background: settings.primaryColor || "#e85d04", color: "#fff", fontWeight: 700, cursor: "pointer", margin: "3px" };
  const card = { background: "#fff", color: "#172033", border: "1px solid #e5e7eb", borderRadius: 13, padding: 16, marginBottom: 13, boxShadow: "0 3px 12px #1018280a" };
  const label = { display: "block", color: "#344054", fontWeight: 650, fontSize: 13 };
  const stats = useMemo(() => [
    ["Total orders", analytics.allOrders || 0], ["Paid orders", analytics.paidOrders || 0],
    ["Customers", analytics.customers || 0], ["Pending orders", analytics.pendingOrders || 0],
    ["Today's sales", `₹${analytics.todayRevenue || 0}`], ["Monthly sales", `₹${analytics.monthRevenue || 0}`],
    ["Total revenue", `₹${analytics.totalRevenue || 0}`], ["Menu items", pizzas.length]
  ], [analytics, pizzas.length]);

  if (!admin || !token) return <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 20, background: "#fff4eb", fontFamily: "Arial" }}>
    <form onSubmit={login} style={{ ...card, width: "min(380px, 100%)", padding: 26 }}>
      <h1 style={{ textAlign: "center" }}>🍕 PizzaHub</h1><h2 style={{ textAlign: "center" }}>Admin Login</h2>
      <label style={label}>Email</label><input style={field} type="email" value={email} onChange={e => setEmail(e.target.value)} required />
      <label style={label}>Password</label><input style={field} type="password" value={password} onChange={e => setPassword(e.target.value)} required />
      {error && <p style={{ color: "#b42318" }}>{error}</p>}
      <button style={{ ...button, width: "100%" }} disabled={busy}>{busy ? "Please wait…" : "Login as Admin"}</button>
      <p style={{ textAlign: "center" }}><a href="/">Back to customer website</a></p>
    </form>
  </div>;

  return <div style={{ minHeight: "100vh", background: "#f3f5f9", color: "#172033", fontFamily: "Arial,sans-serif" }}>
    <header style={{ background: settings.secondaryColor || "#242424", color: "#fff", padding: "15px 20px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
      <div><h2 style={{ margin: 0 }}>{settings.siteName || "PizzaHub"} Admin</h2><small>Business control centre · {admin.name}</small></div>
      <div><button style={button} onClick={loadAll}>↻ Refresh</button><button style={{ ...button, background: "#555" }} onClick={logout}>Logout</button></div>
    </header>
    <div style={{ display: "flex", minHeight: "calc(100vh - 65px)" }}>
      <aside style={{ width: 205, flexShrink: 0, background: "#202735", padding: "14px 9px", display: "flex", flexDirection: "column", gap: 5 }}>
        {tabs.map(([key, title]) => <button key={key} onClick={() => setTab(key)} style={{ textAlign: "left", border: 0, borderRadius: 8, padding: "11px 10px", color: "#fff", background: tab === key ? (settings.primaryColor || "#e85d04") : "transparent", cursor: "pointer" }}>{title}</button>)}
      </aside>
      <main style={{ padding: 20, width: "100%", maxWidth: 1250, margin: "0 auto", minWidth: 0 }}>
        {message && <div style={{ ...card, borderLeft: "4px solid #159455", color: "#087443" }}>{message}</div>}
        {error && <div style={{ ...card, borderLeft: "4px solid #c62828", color: "#b42318" }}>{error}</div>}
        {busy && <p>Working…</p>}

        {tab === "overview" && <><h1>Business overview</h1><div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(145px,1fr))", gap: 12 }}>{stats.map(([name, value]) => <div key={name} style={card}><small>{name}</small><h2 style={{ margin: "9px 0 0" }}>{value}</h2></div>)}</div><section style={card}><h3>Top-selling items</h3>{(analytics.topItems || []).length ? analytics.topItems.map(x => <p key={x.name}>{x.name} — {x.quantity} sold</p>) : <p>No paid sales yet.</p>}</section><p>Use the navigation to manage the website, menu, orders, stock, customers and promotions.</p></>}

        {tab === "settings" && <section style={card}><h2>Website settings & branding</h2><form onSubmit={saveSettings}>
          {["siteName","tagline","logoUrl","faviconUrl","primaryColor","secondaryColor","heroTitle","heroSubtitle","heroImage","contactEmail","contactPhone","address"].map(k => <label key={k} style={label}>{k.replace(/([A-Z])/g," $1")}<input style={field} value={settings[k] || ""} onChange={e => setSettings({ ...settings, [k]: e.target.value })} /></label>)}
          <label style={label}>About website<textarea style={field} rows="4" value={settings.aboutText || ""} onChange={e => setSettings({ ...settings, aboutText: e.target.value })} /></label>
          <h3>Social links</h3>{["instagram","facebook","youtube"].map(k => <label key={k} style={label}>{k}<input style={field} value={settings.socialLinks?.[k] || ""} onChange={e => setSettings({ ...settings, socialLinks: { ...settings.socialLinks, [k]: e.target.value } })} /></label>)}
          <label><input type="checkbox" checked={!!settings.maintenanceMode} onChange={e => setSettings({ ...settings, maintenanceMode: e.target.checked })} /> Enable maintenance mode (setting is saved; customer-side maintenance screen must be connected separately)</label><p><button style={button}>Save website settings</button></p>
        </form></section>}

        {tab === "audio" && <>
          <section style={card}>
            <h2>🔊 Audio manager</h2>
            <p>Upload separate sounds for customer buttons and notifications. Audio files are hosted in your Cloudinary account.</p>
            <label style={label}>Cloudinary cloud name<input style={field} value={cloudName} onChange={e => setCloudName(e.target.value)} placeholder="your-cloud-name" /></label>
            <label style={label}>Unsigned upload preset<input style={field} value={uploadPreset} onChange={e => setUploadPreset(e.target.value)} placeholder="pizzahub_audio" /></label>
            <p style={{ fontSize: 12, color: "#667085" }}>In Cloudinary, create an unsigned upload preset for audio/video uploads. These two values are saved only in this browser.</p>
            <label style={label}>Master volume: {Math.round(Number(settings.audioVolume ?? 0.65) * 100)}%<input style={{ ...field, padding: 0 }} type="range" min="0" max="1" step="0.05" value={settings.audioVolume ?? 0.65} onChange={e => setSettings(old => ({ ...old, audioVolume: Number(e.target.value) }))} /></label>
          </section>
          {Object.entries(AUDIO_LABELS).map(([key, title]) => <section key={key} style={card}>
            <h3 style={{ marginTop: 0 }}>{title}</h3>
            {settings.audioSounds?.[key] ? <audio controls preload="none" src={settings.audioSounds[key]} style={{ width: "100%" }} /> : <p style={{ color: "#667085" }}>No sound assigned yet.</p>}
            <label style={label}>Audio URL<input style={field} type="url" value={settings.audioSounds?.[key] || ""} placeholder="Paste an audio URL or upload a file below" onChange={e => setSettings(old => ({ ...old, audioSounds: { ...EMPTY_AUDIO, ...(old.audioSounds || {}), [key]: e.target.value } }))} /></label>
            <input type="file" accept="audio/*,.mp3,.wav,.ogg,.m4a" disabled={!!audioUploading} onChange={e => { uploadAudio(key, e.target.files?.[0]); e.target.value = ""; }} />
            {audioUploading === key && <p>Uploading {title.toLowerCase()} audio…</p>}
            <div style={{ marginTop: 10 }}><button type="button" style={button} onClick={() => previewAudio(settings.audioSounds?.[key])} disabled={!settings.audioSounds?.[key]}>▶ Preview</button><button type="button" style={{ ...button, background: "#b42318" }} onClick={() => setSettings(old => ({ ...old, audioSounds: { ...EMPTY_AUDIO, ...(old.audioSounds || {}), [key]: "" } }))}>Remove</button></div>
          </section>)}
          <button type="button" style={{ ...button, padding: "13px 20px" }} onClick={saveAudioSettings} disabled={busy}>Save and publish audio settings</button>
        </>}

        {tab === "menu" && <><section style={card}><h2>{editingPizza ? "Edit pizza" : "Add pizza"}</h2><form onSubmit={savePizza}>
          <label style={label}>Name<input style={field} value={pizza.name} onChange={e => setPizza({ ...pizza, name: e.target.value })} required /></label>
          <label style={label}>Description<textarea style={field} value={pizza.description} onChange={e => setPizza({ ...pizza, description: e.target.value })} /></label>
          <label style={label}>Image URL<input style={field} type="url" value={pizza.image} onChange={e => setPizza({ ...pizza, image: e.target.value })} /></label>
          <label style={label}>Price (₹)<input style={field} type="number" min="0" step="0.01" value={pizza.price} onChange={e => setPizza({ ...pizza, price: e.target.value })} required /></label>
          <label style={label}>Category<select style={field} value={pizza.category} onChange={e => setPizza({ ...pizza, category: e.target.value })}><option>Vegetarian</option><option>Non-Vegetarian</option></select></label>
          <label><input type="checkbox" checked={pizza.available} onChange={e => setPizza({ ...pizza, available: e.target.checked })} /> Available to customers</label><p><button style={button}>{editingPizza ? "Save changes" : "Add pizza"}</button>{editingPizza && <button type="button" style={{ ...button, background: "#555" }} onClick={() => { setEditingPizza(""); setPizza(EMPTY_PIZZA); }}>Cancel</button>}</p>
        </form></section><h2>Menu ({pizzas.length})</h2>{pizzas.map(p => <div key={p._id} style={card}><b>{p.name}</b> · ₹{p.price} · {p.category} · {p.available ? "Available" : "Hidden"}<p>{p.description}</p><button style={button} onClick={() => { setPizza({ name:p.name, description:p.description || "", image:p.image || "", price:p.price, category:p.category, available:p.available }); setEditingPizza(p._id); }}>Edit</button><button style={{ ...button, background:"#b42318" }} onClick={() => request(async () => { await API.delete(`/admin/pizzas/${p._id}`, { headers }); await loadAll(); })}>Hide from menu</button></div>)}</>}

        {tab === "orders" && <><h2>Orders ({orders.length})</h2>{orders.map(o => <div key={o._id} style={card}><b>#{o._id.slice(-8)}</b> · {new Date(o.createdAt).toLocaleString()}<p>Customer: {o.user?.name || "Unknown"} · {o.user?.email || ""}</p><p>Total: ₹{o.totalAmount} · Payment: <b>{o.paymentStatus}</b></p><p>Delivery: {o.deliveryAddress}</p>{o.items.map((it,i) => <p key={it._id || i}>{it.name} × {it.quantity} {it.customization?.base ? `(${it.customization.base}, ${it.customization.sauce}, ${it.customization.cheese})` : ""}</p>)}<label style={label}>Delivery status<select style={field} value={o.orderStatus} onChange={e => updateOrder(o._id,e.target.value)}>{["Order Received","In Kitchen","Sent to Delivery","Delivered","Cancelled"].map(s => <option key={s}>{s}</option>)}</select></label>{o.paymentStatus === "paid" && <button style={{ ...button, background:"#b42318" }} onClick={() => refund(o)}>Request full refund</button>}</div>)}</>}

        {tab === "inventory" && <><section style={card}><h2>Add / update stock</h2><form onSubmit={saveStock}><label style={label}>Ingredient name<input style={field} value={stock.name} onChange={e => setStock({ ...stock, name:e.target.value })} required /></label><label style={label}>Category<select style={field} value={stock.category} onChange={e => setStock({ ...stock, category:e.target.value })}>{["base","sauce","cheese","vegetable"].map(c => <option key={c}>{c}</option>)}</select></label><label style={label}>Quantity<input style={field} type="number" min="0" value={stock.quantity} onChange={e => setStock({ ...stock, quantity:e.target.value })} required /></label><label style={label}>Unit<input style={field} value={stock.unit} onChange={e => setStock({ ...stock, unit:e.target.value })} /></label><label style={label}>Low-stock threshold<input style={field} type="number" min="0" value={stock.lowStockThreshold} onChange={e => setStock({ ...stock, lowStockThreshold:e.target.value })} /></label><button style={button}>Save stock</button></form></section><h2>Current inventory ({inventory.length})</h2>{inventory.map(i => <div key={i._id} style={card}><b>{i.name}</b> · {i.category}<p>{i.quantity} {i.unit} · Alert at {i.lowStockThreshold}</p><b style={{ color:i.quantity <= i.lowStockThreshold ? "#b42318" : "#087443" }}>{i.quantity <= i.lowStockThreshold ? "LOW STOCK" : "Stock available"}</b><p><button style={button} onClick={() => setStock({ name:i.name, category:i.category, quantity:i.quantity, unit:i.unit, lowStockThreshold:i.lowStockThreshold })}>Edit quantity</button><button style={{ ...button, background:"#b42318" }} onClick={() => request(async () => { await API.delete(`/admin/inventory/${i._id}`, { headers }); await loadAll(); })}>Delete</button></p></div>)}</>}

        {tab === "customers" && <><h2>Customers ({customers.length})</h2>{customers.map(c => <div key={c._id} style={card}><b>{c.name}</b><p>{c.email} · {c.isVerified ? "Verified" : "Not verified"} · {c.isBlocked ? "Blocked" : "Active"}</p><button style={button} onClick={() => request(async () => { await API.patch(`/admin/customers/${c._id}/status`, { isBlocked:!c.isBlocked }, { headers }); await loadAll(); })}>{c.isBlocked ? "Unblock" : "Block"} customer</button><button style={{ ...button, background:"#475467" }} onClick={() => customerOrdersFor(c._id)}>View order history</button><button style={{ ...button, background:"#344054" }} onClick={() => { if (!window.confirm(`Promote ${c.email} to administrator?`)) return; request(async () => { await API.patch(`/admin/admins/${c._id}/role`, { role:"admin" }, { headers }); await loadAll(); }); }}>Promote to admin</button>{customerOrders[c._id] && <div><b>Order history</b>{customerOrders[c._id].map(o => <p key={o._id}>#{o._id.slice(-8)} · ₹{o.totalAmount} · {o.paymentStatus} · {o.orderStatus}</p>)}</div>}</div>)}</>}

        {tab === "coupons" && <><section style={card}><h2>Create coupon</h2><form onSubmit={saveCoupon}><label style={label}>Code<input style={field} value={coupon.code} onChange={e => setCoupon({ ...coupon, code:e.target.value.toUpperCase() })} required /></label><label style={label}>Description<input style={field} value={coupon.description} onChange={e => setCoupon({ ...coupon, description:e.target.value })} /></label><label style={label}>Discount type<select style={field} value={coupon.discountType} onChange={e => setCoupon({ ...coupon, discountType:e.target.value })}><option value="percentage">Percentage</option><option value="fixed">Fixed rupees</option></select></label>{["discountValue","minimumOrder","maxDiscount","usageLimit"].map(k => <label key={k} style={label}>{k}<input style={field} type="number" min="0" value={coupon[k]} onChange={e => setCoupon({ ...coupon, [k]:e.target.value })} /></label>)}<label style={label}>Expiry date<input style={field} type="date" value={coupon.expiresAt} onChange={e => setCoupon({ ...coupon, expiresAt:e.target.value })} /></label><button style={button}>Create coupon</button></form></section><h2>Coupons</h2>{coupons.map(c => <div key={c._id} style={card}><b>{c.code}</b> · {c.discountType === "percentage" ? `${c.discountValue}%` : `₹${c.discountValue}`} · Used {c.usedCount}/{c.usageLimit || "∞"}<p>{c.description} · {c.active ? "Active" : "Inactive"}</p><button style={button} onClick={() => request(async () => { await API.put(`/admin/coupons/${c._id}`, { active:!c.active }, { headers }); await loadAll(); })}>{c.active ? "Disable" : "Enable"}</button><button style={{ ...button, background:"#b42318" }} onClick={() => request(async () => { await API.delete(`/admin/coupons/${c._id}`, { headers }); await loadAll(); })}>Delete</button></div>)}</>}

        {tab === "payments" && <><h2>Payment records</h2>{orders.map(o => <div key={o._id} style={card}><b>Order #{o._id.slice(-8)}</b><p>Amount ₹{o.totalAmount} · Status {o.paymentStatus}</p><p>Razorpay payment ID: {o.paymentId || "—"}</p><p>Razorpay order ID: {o.razorpayOrderId || "—"}</p>{o.paymentStatus === "paid" && <button style={{ ...button, background:"#b42318" }} onClick={() => refund(o)}>Request full refund</button>}</div>)}</>}

        {tab === "analytics" && <><h2>Sales analytics</h2><div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(160px,1fr))", gap:10 }}>{stats.slice(0,7).map(([k,v]) => <div key={k} style={card}><small>{k}</small><h2>{v}</h2></div>)}</div><section style={card}><h3>Popular items</h3>{(analytics.topItems || []).map(i => <p key={i.name}>{i.name}: {i.quantity} sold</p>)}</section></>}

        {tab === "admins" && <><h2>Administrator accounts</h2><p>Existing administrators are listed below. Only existing verified accounts can be promoted or demoted. You cannot change your own role.</p>{admins.map(a => <div key={a._id} style={card}><b>{a.name}</b><p>{a.email} · {a.isVerified ? "Verified" : "Not verified"}</p><button style={{ ...button, background:"#b42318" }} onClick={() => { if (!window.confirm(`Remove administrator access from ${a.email}?`)) return; request(async () => { await API.patch(`/admin/admins/${a._id}/role`, { role:"user" }, { headers }); await loadAll(); }); }}>Remove admin access</button></div>)}</>}
      </main>
    </div>
    <style>{`@media(max-width:700px){main{padding:12px!important} aside{width:125px!important} aside button{font-size:11px;padding:9px 5px!important} }`}</style>
  </div>;
}

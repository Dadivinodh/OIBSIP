
import { textKey } from "./texts";
import AirControl from "./AirControl";
import SiteLayout from "./SiteLayout";
import { FloatingIdol, SheruBuddy } from "./Effects";
import React, { useEffect, useMemo, useState } from "react";
import API from "./api";
import { io } from "socket.io-client";
import Admin from "./Admin";

const bases = [
  { name: "Classic Hand Tossed", price: 100 },
  { name: "Thin Crust", price: 120 },
  { name: "Cheese Burst", price: 150 },
  { name: "Whole Wheat", price: 130 },
  { name: "Pan Pizza", price: 140 }
];

const sauces = [
  { name: "Classic Tomato", price: 20 },
  { name: "Spicy Red", price: 25 },
  { name: "BBQ Sauce", price: 30 },
  { name: "Pesto Sauce", price: 40 },
  { name: "Creamy Garlic", price: 35 }
];

const cheeses = [
  { name: "Mozzarella", price: 40 },
  { name: "Cheddar", price: 50 },
  { name: "Parmesan", price: 60 },
  { name: "Vegan Cheese", price: 65 }
];

const vegetables = [
  { name: "Onion", price: 15 },
  { name: "Tomato", price: 15 },
  { name: "Capsicum", price: 20 },
  { name: "Mushroom", price: 25 },
  { name: "Olives", price: 25 },
  { name: "Sweet Corn", price: 20 },
  { name: "Jalapeno", price: 20 },
  { name: "Pineapple", price: 25 }
];

const authHeaders = () => ({
  Authorization: `Bearer ${localStorage.getItem("token")}`
});

const loadRazorpay = () =>
  new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }

    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";

    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);

    document.body.appendChild(script);
  });

let TEXTS = {};
const t = (text) => TEXTS[textKey(text)] || text;

export default function App() {
  const playSound = (key) => {
    const sounds = websiteSettings.audioSounds || {};
    // Login results stay silent unless they have their own music.
    const url = sounds[key] || (key.startsWith("pizza_") && sounds.addToCart) || (!key.startsWith("login") && key !== "tapAnywhere" && sounds.buttonClick);
    if (!url || key === "none") return;
    try {
      const audio = new Audio(url);
      audio.volume = Math.max(0, Math.min(1, Number(websiteSettings.audioVolume ?? 0.65)));
      // One sound at a time, so buttons and login results do not overlap.
      window.buttonSound?.pause();
      window.buttonSound = audio;
      audio.play().catch(() => {});
    } catch { /* Sound must never block ordering or navigation. */ }
  };


  const [pizzas, setPizzas] = useState([]);
  const [websiteSettings, setWebsiteSettings] = useState({ siteName: "PizzaHub", tagline: "Fresh pizza, delivered with love.", audioSounds: {}, audioVolume: 0.65, maintenanceMode: false });
  TEXTS = websiteSettings.texts || {};
  const [cart, setCart] = useState([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [showCart, setShowCart] = useState(false);
  const [showLogin, setShowLogin] = useState(false);
  const [showBuilder, setShowBuilder] = useState(false);

  // ORDER TRACKING
  const [showOrders, setShowOrders] = useState(false);
  const [myOrders, setMyOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState("");

  const [selectedBase, setSelectedBase] = useState(bases[0].name);
  const [selectedSauce, setSelectedSauce] = useState(sauces[0].name);
  const [selectedCheese, setSelectedCheese] = useState(cheeses[0].name);
  const [selectedVegetables, setSelectedVegetables] = useState([]);

  const [authMode, setAuthMode] = useState("login");
  const [authLoading, setAuthLoading] = useState(false);
  const [authMessage, setAuthMessage] = useState("");
  const [authError, setAuthError] = useState("");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutMessage, setCheckoutMessage] = useState("");
  const [checkoutError, setCheckoutError] = useState("");

  const [loggedInUser, setLoggedInUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("user")) || null;
    } catch {
      return null;
    }
  });

  // LIVE ORDER TRACKING: authenticated Socket.IO rooms plus a polling fallback.
  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token || !loggedInUser) return;

    const refresh = async () => {
      try {
        const response = await API.get("/orders/my-orders", { headers: authHeaders() });
        setMyOrders(response.data.orders || []);
      } catch { /* Keep the last known status while offline. */ }
    };
    refresh();

    const socketOrigin = new URL(API.defaults.baseURL).origin;
    const socket = io(socketOrigin, {
      transports: ["websocket", "polling"],
      auth: { token }
    });

    socket.on("connect", () => {
      myOrders.forEach((order) => socket.emit("join-order", order._id));
    });

    socket.on("order-updated", (updatedOrder) => {
      playSound("orderUpdate");
      setMyOrders((current) => current.map((order) =>
        order._id === updatedOrder._id ? { ...order, ...updatedOrder } : order
      ));
    });

    // Fallback keeps status fresh if a mobile connection temporarily drops.
    const timer = window.setInterval(refresh, 20000);

    return () => {
      window.clearInterval(timer);
      socket.disconnect();
    };
  }, [loggedInUser, myOrders.map((order) => order._id).join(",")]);

  useEffect(() => {
    const handleAudioAction = (event) => {
      const el = event.target;
      const control = el.closest?.("[data-audio], button, a, input, textarea, select");
      if (control) {
        // Text boxes, tick boxes and buttons without their own name.
        const field = control.type === "radio" || control.type === "checkbox" ? "ingredient"
          : control.id === "coupon-code" ? "couponBox"
          : { search: "searchBox", email: "emailBox", password: "passwordBox", text: "nameBox" }[control.matches("input") && control.type];
        playSound(control.dataset.audio || field || "buttonClick");
      } else if (!el.closest?.("label")) {
        playSound("tapAnywhere");
      }
    };
    document.addEventListener("click", handleAudioAction, true); // true: popups stop clicks before they bubble here
    return () => document.removeEventListener("click", handleAudioAction, true);
  }, [websiteSettings.audioSounds, websiteSettings.audioVolume]);

  // LOAD PUBLIC WEBSITE SETTINGS
  useEffect(() => {
    API.get("/settings")
      .then((response) => setWebsiteSettings((old) => ({ ...old, ...response.data })))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!websiteSettings.faviconUrl) return;
    let favicon = document.querySelector("link[rel~='icon']");
    if (!favicon) {
      favicon = document.createElement("link");
      favicon.rel = "icon";
      document.head.appendChild(favicon);
    }
    favicon.href = websiteSettings.faviconUrl;
  }, [websiteSettings.faviconUrl]);

  useEffect(() => {
    document.documentElement.style.setProperty("--brand-primary", websiteSettings.primaryColor || "#e85d04");
    document.documentElement.style.setProperty("--brand-secondary", websiteSettings.secondaryColor || "#242424");
  }, [websiteSettings.primaryColor, websiteSettings.secondaryColor]);

  // LOAD PIZZAS
  useEffect(() => {
    async function loadPizzas() {
      try {
        const response = await API.get("/pizzas");
        setPizzas(response.data.pizzas || []);
      } catch {
        setError(t("Unable to load pizzas. Please try again."));
      } finally {
        setLoading(false);
      }
    }

    loadPizzas();
  }, []);

  // EMAIL VERIFICATION AND PASSWORD RESET LINKS
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get("token");

    if (window.location.pathname === "/verify-email" && token) {
      API.get("/auth/verify-email", { params: { token } })
        .then((response) => {
          setShowLogin(true);
          setAuthMode("login");
          setAuthMessage(
            response.data.message ||
            t("Email verified successfully! Please login.")
          );
          window.history.replaceState({}, "", "/");
        })
        .catch((err) => {
          setShowLogin(true);
          setAuthError(
            err.response?.data?.message ||
            t("Email verification failed.")
          );
        });
    }

    if (window.location.pathname === "/reset-password" && token) {
      setShowLogin(true);
      setAuthMode("reset");
    }
  }, []);

  const filteredPizzas = useMemo(() => {
    return pizzas.filter((pizza) => {
      const matchesSearch = pizza.name
        .toLowerCase()
        .includes(search.toLowerCase());

      const matchesCategory =
        category === "All" || pizza.category === category;

      return pizza.available && matchesSearch && matchesCategory;
    });
  }, [pizzas, search, category]);

  // ADD NORMAL PIZZA
  const addToCart = (pizza) => {
    const existing = cart.find((item) => item.cartId === pizza._id);
    const available = Number(pizza.stockQuantity ?? 100);
    if (existing && existing.quantity >= available) {
      setError(`Only ${available} ${pizza.name} pizza(s) are available.`);
      return;
    }
    if (!existing && available < 1) {
      setError(`${pizza.name} is currently out of stock.`);
      return;
    }
    setError("");
    setCart((current) => {
      if (current.some((item) => item.cartId === pizza._id)) {
        return current.map((item) => item.cartId === pizza._id ? { ...item, quantity: item.quantity + 1 } : item);
      }
      return [...current, { ...pizza, cartId: pizza._id, unitPrice: pizza.price, quantity: 1, isCustom: false }];
    });
  };

  // CUSTOM PIZZA BUILDER
  const toggleVegetable = (vegetable) => {
    setSelectedVegetables((current) =>
      current.includes(vegetable)
        ? current.filter((item) => item !== vegetable)
        : [...current, vegetable]
    );
  };

  const customPrice =
    bases.find((item) => item.name === selectedBase).price +
    sauces.find((item) => item.name === selectedSauce).price +
    cheeses.find((item) => item.name === selectedCheese).price +
    selectedVegetables.reduce((sum, vegetable) => {
      const item = vegetables.find((v) => v.name === vegetable);
      return sum + (item ? item.price : 0);
    }, 0);

  const addCustomPizza = () => {
    const customId = "custom-" + Date.now();

    const customPizza = {
      cartId: customId,
      _id: customId,
      name: "My Custom Pizza",
      price: customPrice,
      unitPrice: customPrice,
      quantity: 1,
      isCustom: true,
      customization: {
        base: selectedBase,
        sauce: selectedSauce,
        cheese: selectedCheese,
        vegetables: [...selectedVegetables]
      }
    };

    setCart((current) => [...current, customPizza]);
    setShowBuilder(false);
    setShowCart(true);
  };

  // CART QUANTITY
  const changeQuantity = (id, amount) => {
    const target = cart.find((item) => item.cartId === id);
    if (target && !target.isCustom && amount > 0 && target.quantity >= Number(target.stockQuantity ?? 100)) {
      setError(`Only ${target.stockQuantity ?? 100} ${target.name} pizza(s) are available.`);
      return;
    }
    setError("");
    setCart((current) => current.map((item) => item.cartId === id ? { ...item, quantity: item.quantity + amount } : item).filter((item) => item.quantity > 0));
  };

  const totalItems = cart.reduce(
    (sum, item) => sum + item.quantity,
    0
  );

  const totalPrice = cart.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0
  );

  // COUPON: an applied quote is only valid for the cart it was priced on.
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [couponError, setCouponError] = useState("");
  const [couponBusy, setCouponBusy] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  const cartKey = JSON.stringify(cart.map((i) => [i.cartId, i.quantity]));
  const coupon = appliedCoupon?.cartKey === cartKey ? appliedCoupon : null;
  const payable = coupon ? coupon.totalAmount : totalPrice;

  const toOrderItems = () => cart.map((item) => ({
    pizzaId: item.isCustom ? undefined : item._id,
    isCustom: item.isCustom === true,
    quantity: item.quantity,
    customization: item.isCustom ? item.customization : undefined
  }));

  const playSurprise = () => {
    const url = websiteSettings.audioSounds?.couponSurprise;
    if (!url) return;
    const audio = new Audio(url);
    audio.volume = Math.max(0, Math.min(1, Number(websiteSettings.audioVolume ?? 0.65)));
    audio.play().catch(() => {});
  };

  const applyCoupon = async () => {
    setCouponError("");
    setAppliedCoupon(null);
    if (!couponInput.trim()) return setCouponError(t("Enter a coupon code."));
    setCouponBusy(true);
    try {
      const { data } = await API.post(
        "/orders",
        { items: toOrderItems(), couponCode: couponInput, quoteOnly: true },
        { headers: authHeaders() }
      );
      setAppliedCoupon({ ...data, cartKey });
      if (data.surprise) {
        setCelebrate(true);
        playSurprise();
      }
    } catch (err) {
      setCouponError(err.response?.data?.message || t("Unable to apply this coupon."));
    } finally {
      setCouponBusy(false);
    }
  };

  // OPEN AUTHENTICATION
  const openAuth = (mode = "login") => {
    setAuthMode(mode);
    setAuthMessage("");
    setAuthError("");
    setShowLogin(true);
  };

  // LOGIN, REGISTER, FORGOT AND RESET PASSWORD
  const handleAuth = async (e) => {
    e.preventDefault();

    setAuthLoading(true);
    setAuthError("");
    setAuthMessage("");

    try {
      if (authMode === "register") {
        if (password !== confirmPassword) {
          throw new Error("Passwords do not match.");
        }

        const response = await API.post("/auth/register", {
          name,
          email,
          password
        });

        setAuthMessage(
          response.data.message ||
          t("Registration successful! Check your email for verification.")
        );

        setAuthMode("login");
        setPassword("");
        setConfirmPassword("");
      } else if (authMode === "login") {
        const response = await API.post("/auth/login", {
          email,
          password
        });

        localStorage.setItem("token", response.data.token);
        localStorage.setItem(
          "user",
          JSON.stringify(response.data.user)
        );

        playSound("login");
        setLoggedInUser(response.data.user);
        setShowLogin(false);
        setPassword("");
        setAuthError("");
        setAuthMessage("");

        if (cart.length > 0) {
          setShowCart(true);
        }
      } else if (authMode === "forgot") {
        const response = await API.post("/auth/forgot-password", {
          email
        });

        setAuthMessage(
          response.data.message ||
          t("If your account exists, a password reset email has been sent.")
        );
      } else if (authMode === "reset") {
        const token = new URLSearchParams(
          window.location.search
        ).get("token");

        if (!token) {
          throw new Error("Password reset token is missing.");
        }

        if (password !== confirmPassword) {
          throw new Error("Passwords do not match.");
        }

        const response = await API.post(
          `/auth/reset-password/${token}`,
          { password }
        );

        setAuthMessage(
          response.data.message ||
          t("Password reset successful! Please login.")
        );

        setAuthMode("login");
        setPassword("");
        setConfirmPassword("");
        window.history.replaceState({}, "", "/");
      }
    } catch (err) {
      if (authMode === "login") playSound("loginError");
      setAuthError(
        err.response?.data?.message ||
        err.message ||
        t("Something went wrong. Please try again.")
      );
    } finally {
      setAuthLoading(false);
    }
  };

  // LOGOUT
  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");

    setLoggedInUser(null);
    setMyOrders([]);
    setShowOrders(false);
    setPassword("");
    setShowCart(false);
    openAuth("login");
    setAuthMessage(t("You have logged out successfully."));
  };

  // LOAD CUSTOMER ORDERS
  const loadMyOrders = async () => {
    if (!localStorage.getItem("token")) {
      openAuth("login");
      return;
    }

    setShowOrders(true);
    setOrdersLoading(true);
    setOrdersError("");

    try {
      const response = await API.get("/orders/my-orders", {
        headers: authHeaders()
      });

      setMyOrders(response.data.orders || []);
    } catch (err) {
      setOrdersError(
        err.response?.data?.message ||
        t("Unable to load your orders. Please try again.")
      );
    } finally {
      setOrdersLoading(false);
    }
  };

  // RAZORPAY CHECKOUT
  const handleCheckout = async () => {
    setCheckoutError("");
    setCheckoutMessage("");

    if (cart.length === 0) {
      setCheckoutError(t("Your cart is empty."));
      return;
    }

    if (!loggedInUser && !deliveryAddress.trim()) {
      setCheckoutError(t("Please add a delivery address."));
      return;
    }

    setCheckoutLoading(true);

    try {
      const scriptLoaded = await loadRazorpay();

      if (!scriptLoaded) {
        throw new Error(
          "Unable to load Razorpay. Please check your internet connection."
        );
      }

      // CREATE ORDER IN BACKEND
      const orderItems = toOrderItems();

      const orderResponse = await API.post(
        "/orders",
        {
          items: orderItems,
          couponCode: coupon?.code,
          deliveryAddress: deliveryAddress.trim()
        },
        { headers: authHeaders() }
      );

      const savedOrder = orderResponse.data.order;

      if (!savedOrder?._id) {
        throw new Error("Unable to create your order.");
      }

      // CREATE RAZORPAY PAYMENT ORDER
      const paymentResponse = await API.post(
        "/payments/create-order",
        { orderId: savedOrder._id },
        { headers: authHeaders() }
      );

      const paymentData = paymentResponse.data;

      if (!paymentData.key || !paymentData.id) {
        throw new Error("Invalid Razorpay payment details.");
      }

      // OPEN RAZORPAY CHECKOUT
      const options = {
        key: paymentData.key,
        amount: paymentData.amount,
        currency: paymentData.currency,
        name: websiteSettings.siteName || "PizzaHub",
        description: "Pizza Delivery Payment",
        order_id: paymentData.id,

        prefill: {
          name: loggedInUser?.name || "",
          email: loggedInUser?.email || ""
        },

        theme: {
          color: "#e85d04"
        },

        handler: async function (response) {
          try {
            setCheckoutMessage(t("Verifying your payment..."));

            const verifyResponse = await API.post(
              "/payments/verify",
              {
                orderId: savedOrder._id,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature
              },
              { headers: authHeaders() }
            );

            if (
              !verifyResponse.data.success &&
              verifyResponse.data.order?.paymentStatus !== "paid"
            ) {
              throw new Error("Payment verification failed.");
            }

            setCart([]);
            setAppliedCoupon(null);
            setCouponInput("");
            setDeliveryAddress("");
            setShowCart(false);
            if (verifyResponse.data.order) {
              setMyOrders((current) => [
                verifyResponse.data.order,
                ...current.filter((item) => item._id !== verifyResponse.data.order._id)
              ]);
            } else {
              try {
                const latest = await API.get("/orders/my-orders", { headers: authHeaders() });
                setMyOrders(latest.data.orders || []);
              } catch { /* The next order refresh will load it. */ }
            }

            playSound("paymentSuccess");
            setCheckoutMessage(
              `Payment successful! Your order ${savedOrder._id} is confirmed.`
            );

            setCheckoutError("");

            alert(
              `Payment successful! Your order ${savedOrder._id} is confirmed. Please save this order ID.`
            );

            // Refresh order history if it is open
            if (showOrders) {
              loadMyOrders();
            }
          } catch (err) {
            setCheckoutError(
              err.response?.data?.message ||
              err.message ||
              t("Payment verification failed. Please contact support with your payment ID.")
            );
          } finally {
            setCheckoutLoading(false);
          }
        },

        modal: {
          ondismiss: function () {
            setCheckoutLoading(false);
            setCheckoutMessage("");
            setCheckoutError(
              t("Payment was cancelled. Your order is still pending.")
            );
          }
        }
      };

      const razorpayInstance = new window.Razorpay(options);

      razorpayInstance.on("payment.failed", function (response) {
        setCheckoutLoading(false);

        setCheckoutError(
          response.error?.description ||
          t("Payment failed. Please try again.")
        );
      });

      razorpayInstance.open();
    } catch (err) {
      setCheckoutError(
        err.response?.data?.message ||
        err.message ||
        t("Unable to start checkout. Please try again.")
      );

      setCheckoutLoading(false);
    }
  };

  if (window.location.pathname.startsWith("/admin")) {
    return <Admin />;
  }

  return (
    <div className="app">
      {celebrate && (
        <div className="surprise" role="dialog" aria-modal="true" aria-label={t("Coupon surprise")}>
          {Array.from({ length: 40 }, (_, i) => (
            <i key={i} className="confetti" style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 10) * 0.15}s`, background: ["#ffd23f", "#ff5a36", "#2ec4b6", "#fff"][i % 4] }} />
          ))}
          <div className="surprise-card">
            <p><s>{t("20% OFF")}</s></p>
            <h2>{t("25% OFF!")}</h2>
            <p>{t("Surprise! You got an extra 5% discount.")}</p>
            <p><strong>{t("“20 percent kadu 25 tisukondi.”")}</strong></p>
            {websiteSettings.audioSounds?.couponSurprise && (
              <button type="button" data-audio="none" onClick={playSurprise}>{t("🔊 Play again")}</button>
            )}
            <button data-audio="close" type="button" onClick={() => setCelebrate(false)}>{t("Continue")}</button>
          </div>
        </div>
      )}

      <SiteLayout layout={websiteSettings.layout} />
      <AirControl />

      <SheruBuddy
        sound={websiteSettings.audioSounds?.sheruTap}
        volume={websiteSettings.audioVolume}
        image={websiteSettings.heroImage}
      />

      {/* NAVIGATION */}
      <div className="top-stack">
      <div className="promo-banner"><strong>{t("20% OFF")}</strong> {" "}{t("your pizza order. Apply your coupon at checkout.")}</div>
      <header className="navbar">
        <a data-audio="navLink" className="brand" href="#home">
          {websiteSettings.logoUrl ? <img className="brand-logo" src={websiteSettings.logoUrl} alt="" /> : "🍕"} {websiteSettings.siteName || "PizzaHub"}
        </a>

        <nav>
          <a data-audio="navLink" href="#home">{t("Home")}</a>
          <a data-audio="navLink" href="#menu">{t("Our Menu")}</a>
          <a data-audio="navLink" href="#about-footer">{t("About")}</a>
        </nav>

        <div>
          {loggedInUser ? (
            <>
              <span>{t("Hi,")}{" "} {loggedInUser.name}</span>

              <button data-audio="myOrders"
                className="login-button"
                onClick={loadMyOrders}
              >
                {t("My Orders")}
              </button>

              <button data-audio="logout" className="login-button" onClick={logout}>
                {t("Logout")}
              </button>
            </>
          ) : (
            <button data-audio="openLogin"
              className="login-button"
              onClick={() => openAuth("login")}
            >
              {t("Login / Register")}
            </button>
          )}

          <button data-audio="cartOpen"
            className="login-button"
            onClick={() => setShowCart(true)}
          >
            {t("🛒 Cart (")}{totalItems})
          </button>
        </div>
      </header>
      </div>

      <main>
        {/* HERO */}
        <section className="hero" id="home">
          <div className="hero-content">
            <p className="eyebrow">
              {t("FRESHLY BAKED • ALWAYS DELICIOUS")}
            </p>

            <h1>{websiteSettings.heroTitle || "Happiness is a slice of pizza."}</h1>

            <p className="hero-description">
              {websiteSettings.heroSubtitle || "Discover delicious pizzas, choose your favourite and enjoy every bite."}
            </p>

            <a data-audio="orderNow" className="primary-button" href="#menu">
              {t("Order Now →")}
            </a>
          </div>

          {websiteSettings.heroImage ? <FloatingIdol src={websiteSettings.heroImage} alt={t("Featured PizzaHub pizza")} /> : <div className="hero-pizza">🍕</div>}
        </section>

        {/* MENU */}
        <section className="menu-section" id="menu">
          <div className="section-heading">
            <p className="eyebrow">{t("MADE WITH LOVE")}</p>
            <h2>{websiteSettings.menuTitle || "Our Delicious Menu"}</h2>
            <p>{websiteSettings.menuSubtitle || "Fresh flavours, delivered to your door."}</p>
          </div>

          <input
            type="search"
            placeholder={t("Search your favourite pizza...")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          <div className="category-filters">
            {["All", "Vegetarian", "Non-Vegetarian"].map((item) => (
              <button data-audio="filter"
                key={item}
                className={category === item ? "active" : ""}
                onClick={() => setCategory(item)}
              >
                {item}
              </button>
            ))}
          </div>

          {loading && <p>{t("Loading delicious pizzas...")}</p>}
          {error && <p>{error}</p>}

          {!loading && !error && filteredPizzas.length === 0 && (
            <p>{t("No pizzas found. Try another search.")}</p>
          )}

          <div className="pizza-grid">
            {filteredPizzas.map((pizza) => (
              <article className="pizza-card" key={pizza._id}>
                <span className="pizza-tag">{pizza.category}</span>

                <div className="pizza-image">{pizza.image ? <img src={pizza.image} alt={pizza.name} loading="lazy" /> : <span>🍕</span>}</div>

                <h3>{pizza.name}</h3>
                <p>{pizza.description}</p>

                <div className="pizza-card-bottom">
                  <strong>₹{pizza.price}</strong>

                  {Number(pizza.stockQuantity ?? 100) < 1 ? <button type="button" disabled>{t("Out of stock")}</button> : cart.find((item) => item.cartId === pizza._id) ? (
                    <div className="menu-quantity" aria-label={`Quantity of ${pizza.name}`}>
                      <button data-audio="minus" type="button" onClick={() => changeQuantity(pizza._id, -1)} aria-label={t("Decrease quantity")}>−</button>
                      <strong>{cart.find((item) => item.cartId === pizza._id).quantity}</strong>
                      <button data-audio="plus" type="button" onClick={() => addToCart(pizza)} aria-label={t("Increase quantity")}>+</button>
                    </div>
                  ) : (
                    <button data-audio={`pizza_${pizza._id}`} onClick={() => addToCart(pizza)}>{t("Add +")}</button>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* CUSTOM PIZZA SECTION */}
        <section className="custom-section" id="about">
          <div>
            <p className="eyebrow">{t("YOUR PIZZA, YOUR RULES")}</p>

            <h2>{websiteSettings.customTitle || "Create Your Own Pizza"}</h2>

            <p>{websiteSettings.customSubtitle || "Choose your base, sauce, cheese and vegetables. Build a pizza that is completely yours."}</p>
          </div>

          <button data-audio="customPizza" onClick={() => setShowBuilder(true)}>
            {t("Start Building →")}
          </button>
        </section>
      </main>

      {/* ALWAYS-VISIBLE CART / ORDER STATUS BAR */}
      <div className="bottom-order-dock">
        {totalItems > 0 ? (
          <button data-audio="cartOpen" className="dock-main" onClick={() => setShowCart(true)}>
            <span className="dock-icon">🛒</span>
            <span className="dock-copy"><strong>{totalItems} {" "}{t("item")}{totalItems === 1 ? "" : "s"} {" "}{t("in your cart")}</strong><small>{t("Tap to review and checkout")}</small></span>
            <strong className="dock-total">₹{totalPrice}</strong>
            <span className="dock-action">{t("View cart →")}</span>
          </button>
        ) : myOrders.length > 0 ? (
          <button data-audio="myOrders" className="dock-main" onClick={() => setShowOrders(true)}>
            <span className="dock-icon">📦</span>
            <span className="dock-copy"><strong>{t("Latest order ·")}{" "} {myOrders[0].orderStatus || t("Order Received")}</strong><small>{t("Payment:")}{" "} {myOrders[0].paymentStatus || t("pending")}</small></span>
            <span className="dock-action">{t("Track order →")}</span>
          </button>
        ) : (
          <button data-audio="cartOpen" className="dock-main dock-empty" onClick={() => setShowCart(true)}>
            <span className="dock-icon">🛍️</span>
            <span className="dock-copy"><strong>{t("Your cart is ready")}</strong><small>{t("Add your favourite pizza to get started")}</small></span>
            <span className="dock-action">{t("Explore menu →")}</span>
          </button>
        )}
      </div>

      {/* FOOTER */}
      <footer className="site-footer" id="about-footer">
        <p>🍕 {websiteSettings.siteName || "PizzaHub"} — {websiteSettings.tagline || "Made for pizza lovers."}</p>
        {websiteSettings.aboutText && <p className="footer-about">{websiteSettings.aboutText}</p>}
        {(websiteSettings.contactEmail || websiteSettings.contactPhone || websiteSettings.address) && <p className="footer-contact">{websiteSettings.contactEmail}{websiteSettings.contactPhone ? ` · ${websiteSettings.contactPhone}` : ""}{websiteSettings.address ? ` · ${websiteSettings.address}` : ""}</p>}
        <div className="footer-socials">
          {Object.entries(websiteSettings.socialLinks || {}).filter(([, url]) => typeof url === "string" && /^https?:\/\//i.test(url.trim())).map(([name, url]) => <a key={name} href={url} target="_blank" rel="noreferrer">{name.charAt(0).toUpperCase() + name.slice(1)}</a>)}
        </div>
        <small>{t("Pizza Delivery Full-Stack Application")}</small>
      </footer>

      {/* CUSTOMER ORDER HISTORY AND TRACKING */}
      {showOrders && (
        <div className="modal-backdrop" onClick={() => setShowOrders(false)}>
          <div
            onClick={(e) => e.stopPropagation()}
            className="modal builder-modal"
            style={{
              maxWidth: "650px",
              maxHeight: "90vh",
              overflowY: "auto"
            }}
          >
            <button data-audio="close" type="button" className="modal-back-button" onClick={() => setShowOrders(false)}>{t("← Back to menu")}</button>
            <button data-audio="close"
              className="close-button"
              onClick={() => setShowOrders(false)}
            >
              ✕
            </button>

            <h2>{t("📦 My Orders")}</h2>

            <p>{t("View your orders and delivery progress.")}</p>

            {ordersLoading && (
              <p>{t("Loading your orders...")}</p>
            )}

            {ordersError && (
              <p style={{ color: "red" }}>
                {ordersError}
              </p>
            )}

            {!ordersLoading &&
              !ordersError &&
              myOrders.length === 0 && (
                <p>{t("You haven't placed any orders yet.")}</p>
              )}

            {!ordersLoading &&
              myOrders.map((order) => {
                const stages = [
                  "Order Received",
                  "In Kitchen",
                  "Sent to Delivery",
                  "Delivered"
                ];

                const currentStage = stages.indexOf(
                  order.orderStatus
                );

                return (
                  <div className="tracking-card" key={order._id}>
                    <h3>
                      {t("Order #")}{order._id.slice(-8)}
                    </h3>

                    <p>
                      <strong>{t("Date:")}</strong>{" "}
                      {new Date(
                        order.createdAt
                      ).toLocaleString()}
                    </p>

                    <p>
                      <strong>{t("Items:")}</strong>
                    </p>

                    {order.items.map((item) => (
                      <p key={item._id}>
                        🍕 {item.name} × {item.quantity}
                        {" — "}₹{item.price * item.quantity}
                      </p>
                    ))}

                    {order.discount > 0 && <p>{t("Coupon")}{" "} {order.couponCode}: −₹{order.discount}</p>}

                    <h3>
                      {t("Total: ₹")}{order.totalAmount}
                    </h3>

                    <p>
                      <strong>{t("Payment:")}</strong>{" "}
                      <span
                        style={{
                          color:
                            order.paymentStatus === "paid"
                              ? "green"
                              : order.paymentStatus === "pending"
                                ? "#d97706"
                                : "red",
                          fontWeight: "bold"
                        }}
                      >
                        {order.paymentStatus.toUpperCase()}
                      </span>
                    </p>

                    <p>
                      <strong>{t("Order status:")}</strong>{" "}
                      {t(order.orderStatus)}
                    </p>

                    <p>
                      <strong>{t("Delivery address:")}</strong>{" "}
                      {order.deliveryAddress}
                    </p>

                    <hr />

                    <div className="tracking-heading">
                      <div>
                        <span className="tracking-kicker">{t("LIVE ORDER TRACKING")}</span>
                        <h3>{t("Delivery journey")}</h3>
                      </div>
                      <span className={`status-pill ${order.orderStatus === "Delivered" ? "is-done" : order.orderStatus === "Cancelled" ? "is-cancelled" : "is-live"}`}>
                        {order.orderStatus === "Delivered" ? t("Delivered") : order.orderStatus === "Cancelled" ? t("Cancelled") : t("● Live update")}
                      </span>
                    </div>

                    {order.orderStatus === "Cancelled" ? (
                      <p style={{ color: "red" }}>
                        {t("❌ This order has been cancelled.")}
                      </p>
                    ) : (
                      <div className="tracking-timeline">
                        {stages.map((stage, index) => {
                          const completed =
                            currentStage >= index &&
                            currentStage !== -1;

                          return (
                            <div
                              key={stage}
                              className={`tracking-step ${completed ? "completed" : ""} ${currentStage === index ? "current" : ""}`}
                            >
                              <span className="tracking-dot">{completed ? "✓" : index + 1}</span>
                              <div className="tracking-step-copy">
                                <strong>{stage}</strong>
                                <small>{currentStage === index ? t("Your order is at this stage") : completed ? t("Completed") : t("Coming up next")}</small>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}

            <p className="tracking-live-note">{t("● Status updates automatically. Keep this screen open for live progress.")}</p>
            <button data-audio="myOrders" className="primary-button" style={{ width: "100%", marginTop: "20px" }} onClick={loadMyOrders} disabled={ordersLoading}>
              {ordersLoading ? t("Refreshing...") : t("Refresh Orders")}
            </button>
          </div>
        </div>
      )}

      {/* CUSTOM PIZZA BUILDER */}
      {showBuilder && (
        <div className="modal-backdrop" onClick={() => setShowBuilder(false)}>
          <div
            onClick={(e) => e.stopPropagation()}
            className="modal"
            style={{
              maxWidth: "650px",
              maxHeight: "90vh",
              overflowY: "auto"
            }}
          >
            <button data-audio="close" type="button" className="modal-back-button" onClick={() => setShowBuilder(false)}>{t("← Back to menu")}</button>
            <button data-audio="close"
              className="close-button"
              onClick={() => setShowBuilder(false)}
            >
              ✕
            </button>

            <h2>{t("🍕 Build Your Own Pizza")}</h2>

            <p>{t("Choose your favourite ingredients.")}</p>

            <h3>{t("1. Choose your base")}</h3>

            {bases.map((item) => (
              <label
                key={item.name}
                className="builder-option"
              >
                <input
                  type="radio"
                  name="base"
                  checked={selectedBase === item.name}
                  onChange={() => setSelectedBase(item.name)}
                />
                {" "}{t(item.name)} — ₹{item.price}
              </label>
            ))}

            <hr />

            <h3>{t("2. Choose your sauce")}</h3>

            {sauces.map((item) => (
              <label
                key={item.name}
                className="builder-option"
              >
                <input
                  type="radio"
                  name="sauce"
                  checked={selectedSauce === item.name}
                  onChange={() => setSelectedSauce(item.name)}
                />
                {" "}{t(item.name)} — ₹{item.price}
              </label>
            ))}

            <hr />

            <h3>{t("3. Choose your cheese")}</h3>

            {cheeses.map((item) => (
              <label
                key={item.name}
                className="builder-option"
              >
                <input
                  type="radio"
                  name="cheese"
                  checked={selectedCheese === item.name}
                  onChange={() => setSelectedCheese(item.name)}
                />
                {" "}{t(item.name)} — ₹{item.price}
              </label>
            ))}

            <hr />

            <h3>{t("4. Select your vegetables")}</h3>

            <p>{t("You can select multiple vegetables.")}</p>

            {vegetables.map((item) => (
              <label
                key={item.name}
                className="builder-option"
              >
                <input
                  type="checkbox"
                  checked={selectedVegetables.includes(item.name)}
                  onChange={() => toggleVegetable(item.name)}
                />
                {" "}{t(item.name)} — ₹{item.price}
              </label>
            ))}

            <hr />

            <div
              style={{
                background: "#fff3e8",
                padding: "15px",
                borderRadius: "10px"
              }}
            >
              <h3>{t("Your Pizza Summary")}</h3>

              <p>{t("Base:")}{" "} {selectedBase}</p>
              <p>{t("Sauce:")}{" "} {selectedSauce}</p>
              <p>{t("Cheese:")}{" "} {selectedCheese}</p>

              <p>
                {t("Vegetables:")}{" "}
                {selectedVegetables.length
                  ? selectedVegetables.join(", ")
                  : t("None selected")}
              </p>

              <h2>{t("Total: ₹")}{customPrice}</h2>
            </div>

            <button data-audio="customAdd"
              className="primary-button"
              style={{
                marginTop: "15px",
                width: "100%"
              }}
              onClick={addCustomPizza}
            >
              {t("Add Custom Pizza to Cart — ₹")}{customPrice}
            </button>
          </div>
        </div>
      )}

      {/* SHOPPING CART AND CHECKOUT */}
      {showCart && (
        <div className="modal-backdrop" onClick={() => setShowCart(false)}>
          <div
            onClick={(e) => e.stopPropagation()}
            className="modal checkout-modal"
            style={{
              maxWidth: "600px",
              maxHeight: "90vh",
              overflowY: "auto"
            }}
          >
            <button data-audio="close" type="button" className="modal-back-button" onClick={() => setShowCart(false)}>{t("← Back to menu")}</button>
            <button data-audio="close"
              className="close-button"
              onClick={() => setShowCart(false)}
            >
              ✕
            </button>

            <p className="auth-eyebrow">{t("YOUR ORDER")}</p>
            <h2>{t("Your Shopping Cart 🛒")}</h2>
            <p className="checkout-subtitle">{t("Review your pizzas, add delivery details and complete your order securely.")}</p>

            {cart.length === 0 && (
              <p>{t("Your cart is empty.")}</p>
            )}

            {cart.map((item) => (
              <div key={item.cartId} className="checkout-line-item">
                <h3>{item.name}</h3>

                <p>
                  ₹{item.unitPrice} × {item.quantity}
                </p>

                {item.isCustom && (
                  <div>
                    <p>{t("Base:")}{" "} {item.customization.base}</p>
                    <p>{t("Sauce:")}{" "} {item.customization.sauce}</p>
                    <p>{t("Cheese:")}{" "} {item.customization.cheese}</p>

                    <p>
                      {t("Vegetables:")}{" "}
                      {item.customization.vegetables.join(", ") || t("None")}
                    </p>
                  </div>
                )}

                <button data-audio="minus"
                  onClick={() =>
                    changeQuantity(item.cartId, -1)
                  }
                >
                  −
                </button>

                <strong> {item.quantity} </strong>

                <button data-audio="plus"
                  onClick={() =>
                    changeQuantity(item.cartId, 1)
                  }
                >
                  +
                </button>
              </div>
            ))}

            {cart.length > 0 && (
              <div className="coupon-box">
                <label htmlFor="coupon-code">{t("Have a coupon?")}</label>
                <div className="coupon-row">
                  <input id="coupon-code" value={couponInput} maxLength={24} placeholder={t("Enter code")}
                    disabled={checkoutLoading}
                    onChange={(e) => { setCouponInput(e.target.value.toUpperCase()); setAppliedCoupon(null); setCouponError(""); }}
                    onKeyDown={(e) => e.key === "Enter" && applyCoupon()} />
                  {coupon ? (
                    <button data-audio="couponRemove" type="button" disabled={checkoutLoading} onClick={() => { setAppliedCoupon(null); setCouponInput(""); }}>{t("Remove")}</button>
                  ) : (
                    <button type="button" data-audio="couponApply" disabled={couponBusy || checkoutLoading} onClick={applyCoupon}>{couponBusy ? t("Checking...") : t("Apply")}</button>
                  )}
                </div>
                {couponError && <p className="coupon-bad" role="alert">{couponError}</p>}
                {coupon && <p className="coupon-ok" role="status">{coupon.code} {" "}{t("applied. You save ₹")}{coupon.discount}.</p>}
              </div>
            )}

            {coupon && <p>{t("Subtotal: ₹")}{coupon.subtotal}<br />{t("Discount: −₹")}{coupon.discount}</p>}
            <h3>{t("Total: ₹")}{payable}</h3>

            {cart.length > 0 && (
              <>
                <label
                  htmlFor="delivery-address"
                  style={{
                    display: "block",
                    margin: "15px 0 8px"
                  }}
                >
                  {t("Delivery Address")}{" "} {loggedInUser && <span className="optional-label">{t("Optional")}</span>}
                </label>

                <textarea data-audio="address"
                  id="delivery-address"
                  placeholder={loggedInUser ? t("Add a delivery address (optional)") : t("Add your delivery address")}
                  value={deliveryAddress}
                  onChange={(e) =>
                    setDeliveryAddress(e.target.value)
                  }
                  rows={3}
                  maxLength={500}
                  style={{
                    width: "100%",
                    padding: "12px",
                    borderRadius: "8px",
                    boxSizing: "border-box"
                  }}
                />

                {checkoutError && (
                  <p style={{ color: "red" }}>
                    {checkoutError}
                  </p>
                )}

                {checkoutMessage && (
                  <p style={{ color: "green" }}>
                    {checkoutMessage}
                  </p>
                )}

                <button data-audio="checkout"
                  className="primary-button"
                  style={{
                    width: "100%",
                    marginTop: "15px"
                  }}
                  disabled={checkoutLoading}
                  onClick={handleCheckout}
                >
                  {checkoutLoading
                    ? t("Processing...")
                    : `Proceed to Payment — ₹${payable}`}
                </button>

                <p
                  style={{
                    fontSize: "12px",
                    marginTop: "10px"
                  }}
                >
                  {t("Secure payment through Razorpay Test Mode. No real money is charged in test mode.")}
                </p>
              </>
            )}
          </div>
        </div>
      )}

      {/* LOGIN AND REGISTRATION */}
      {showLogin && (
        <div className="modal-backdrop auth-backdrop" onClick={() => setShowLogin(false)}>
          <div className="modal auth-modal" onClick={(e) => e.stopPropagation()}>
            <button data-audio="close" type="button" className="modal-back-button" onClick={() => setShowLogin(false)}>{t("← Back")}</button>
            <button data-audio="close"
              className="close-button"
              onClick={() => setShowLogin(false)}
            >
              ✕
            </button>
            <div className="auth-brand-mark">🍕</div>
            <p className="auth-eyebrow">{websiteSettings.siteName || "PizzaHub"} {" "}{t("· FRESHLY MADE")}</p>
            <h2>
              {authMode === "register" && (websiteSettings.registerTitle || "Create your account")}
              {authMode === "login" && (websiteSettings.loginTitle || `Welcome back to ${websiteSettings.siteName || "PizzaHub"}`)}
              {authMode === "forgot" && t("Forgot Password?")}
              {authMode === "reset" && t("Create New Password")}
            </h2>
            <p className="auth-intro">
              {authMode === "register" ? (websiteSettings.registerSubtitle || "Join us and make your next meal special.") : authMode === "login" ? (websiteSettings.loginSubtitle || "Sign in to order your favourites and follow every delivery.") : t("We'll help you get back into your account.")}
            </p>

            {authMessage && (
              <p style={{ color: "green" }}>
                {authMessage}
              </p>
            )}

            {authError && (
              <p style={{ color: "red" }}>
                {authError}
              </p>
            )}

            <form className="auth-form" onSubmit={handleAuth}>
              {authMode === "register" && (
                <input
                  type="text"
                  placeholder={t("Your full name")}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              )}

              {authMode !== "reset" && (
                <input
                  type="email"
                  placeholder={t("Email address")}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              )}

              {(authMode === "login" ||
                authMode === "register" ||
                authMode === "reset") && (
                <input
                  type="password"
                  placeholder={
                    authMode === "reset"
                      ? t("New password")
                      : t("Password")
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={8}
                  required
                />
              )}

              {(authMode === "register" ||
                authMode === "reset") && (
                <input
                  type="password"
                  placeholder={t("Confirm password")}
                  value={confirmPassword}
                  onChange={(e) =>
                    setConfirmPassword(e.target.value)
                  }
                  minLength={8}
                  required
                />
              )}

              <button data-audio={`${authMode}Submit`}
                type="submit"
                className="primary-button"
                disabled={authLoading}
              >
                {authLoading
                  ? t("Please wait...")
                  : authMode === "register"
                    ? t("Create Account")
                    : authMode === "forgot"
                      ? t("Send Reset Link")
                      : authMode === "reset"
                        ? t("Reset Password")
                        : t("Login")}
              </button>
            </form>

            {authMode === "login" && (
              <>
                <p>
                  {t("Don't have an account?")}{" "}
                  <button data-audio="switchAuth"
                    onClick={() => openAuth("register")}
                  >
                    {t("Register")}
                  </button>
                </p>

                <button data-audio="forgot"
                  onClick={() => openAuth("forgot")}
                >
                  {t("Forgot Password?")}
                </button>
              </>
            )}

            {authMode === "register" && (
              <p>
                {t("Already have an account?")}{" "}
                <button data-audio="switchAuth"
                  onClick={() => openAuth("login")}
                >
                  {t("Login")}
                </button>
              </p>
            )}

            {(authMode === "forgot" ||
              authMode === "reset") && (
              <p>
                <button data-audio="switchAuth"
                  onClick={() => openAuth("login")}
                >
                  {t("Back to Login")}
                </button>
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

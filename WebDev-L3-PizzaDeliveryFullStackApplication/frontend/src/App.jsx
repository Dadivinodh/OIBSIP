
import React, { useEffect, useMemo, useState } from "react";
import API from "./api";

export default function App() {
  const [pizzas, setPizzas] = useState([]);
  const [cart, setCart] = useState([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showCart, setShowCart] = useState(false);
  const [showLogin, setShowLogin] = useState(false);

  const [authMode, setAuthMode] = useState("login");
  const [authLoading, setAuthLoading] = useState(false);
  const [authMessage, setAuthMessage] = useState("");
  const [authError, setAuthError] = useState("");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [loggedInUser, setLoggedInUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("user")) || null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    async function loadPizzas() {
      try {
        const response = await API.get("/pizzas");
        setPizzas(response.data.pizzas || []);
      } catch {
        setError("Unable to load pizzas. Please try again.");
      } finally {
        setLoading(false);
      }
    }

    loadPizzas();
  }, []);

  // Handle email verification links
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get("token");

    if (window.location.pathname === "/verify-email" && token) {
      API.get("/auth/verify-email", { params: { token } })
        .then((response) => {
          setShowLogin(true);
          setAuthMode("login");
          setAuthMessage(
            response.data.message || "Email verified successfully! Please login."
          );
          window.history.replaceState({}, "", "/");
        })
        .catch((err) => {
          setShowLogin(true);
          setAuthError(
            err.response?.data?.message || "Email verification failed."
          );
        });
    }

    // Handle password reset links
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

  const addToCart = (pizza) => {
    setCart((current) => {
      const existing = current.find((item) => item._id === pizza._id);

      if (existing) {
        return current.map((item) =>
          item._id === pizza._id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }

      return [...current, { ...pizza, quantity: 1 }];
    });
  };

  const changeQuantity = (id, amount) => {
    setCart((current) =>
      current
        .map((item) =>
          item._id === id
            ? { ...item, quantity: item.quantity + amount }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const totalItems = cart.reduce(
    (sum, item) => sum + item.quantity,
    0
  );

  const totalPrice = cart.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );

  const openAuth = (mode = "login") => {
    setAuthMode(mode);
    setAuthMessage("");
    setAuthError("");
    setShowLogin(true);
  };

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
          "Registration successful! Check your email for verification."
        );
        setAuthMode("login");
        setPassword("");
        setConfirmPassword("");
      }

      else if (authMode === "login") {
        const response = await API.post("/auth/login", {
          email,
          password
        });

        localStorage.setItem("token", response.data.token);
        localStorage.setItem("user", JSON.stringify(response.data.user));

        setLoggedInUser(response.data.user);
        setShowLogin(false);
        setPassword("");
      }

      else if (authMode === "forgot") {
        const response = await API.post("/auth/forgot-password", {
          email
        });

        setAuthMessage(
          response.data.message ||
          "If your account exists, a password reset email has been sent."
        );
      }

      else if (authMode === "reset") {
        const token = new URLSearchParams(window.location.search).get("token");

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
          response.data.message || "Password reset successful! Please login."
        );

        setAuthMode("login");
        setPassword("");
        setConfirmPassword("");
        window.history.replaceState({}, "", "/");
      }
    } catch (err) {
      setAuthError(
        err.response?.data?.message ||
        err.message ||
        "Something went wrong. Please try again."
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setLoggedInUser(null);
    setAuthMessage("You have logged out successfully.");
    openAuth("login");
  };

  return (
    <div className="app">
      <header className="navbar">
        <a className="brand" href="#home">
          🍕 Pizza<span>Hub</span>
        </a>

        <nav>
          <a href="#home">Home</a>
          <a href="#menu">Our Menu</a>
          <a href="#about">About</a>
        </nav>

        <div>
          {loggedInUser ? (
            <>
              <span>Hi, {loggedInUser.name}</span>
              <button className="login-button" onClick={logout}>
                Logout
              </button>
            </>
          ) : (
            <button
              className="login-button"
              onClick={() => openAuth("login")}
            >
              Login / Register
            </button>
          )}

          <button
            className="login-button"
            onClick={() => setShowCart(true)}
          >
            🛒 Cart ({totalItems})
          </button>
        </div>
      </header>

      <main>
        <section className="hero" id="home">
          <div className="hero-content">
            <p className="eyebrow">FRESHLY BAKED • ALWAYS DELICIOUS</p>
            <h1>
              Happiness is
              <br />
              <span>a slice of pizza.</span>
            </h1>
            <p className="hero-description">
              Discover delicious pizzas, choose your favourite
              and enjoy every bite.
            </p>
            <a className="primary-button" href="#menu">
              Order Now →
            </a>
          </div>

          <div className="hero-pizza">🍕</div>
        </section>

        <section className="menu-section" id="menu">
          <div className="section-heading">
            <p className="eyebrow">MADE WITH LOVE</p>
            <h2>Our Delicious Menu</h2>
            <p>Fresh flavours, delivered to your door.</p>
          </div>

          <input
            type="search"
            placeholder="Search your favourite pizza..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          <div className="category-filters">
            {["All", "Vegetarian", "Non-Vegetarian"].map((item) => (
              <button
                key={item}
                className={category === item ? "active" : ""}
                onClick={() => setCategory(item)}
              >
                {item}
              </button>
            ))}
          </div>

          {loading && <p>Loading delicious pizzas...</p>}
          {error && <p>{error}</p>}

          {!loading && !error && filteredPizzas.length === 0 && (
            <p>No pizzas found. Try another search.</p>
          )}

          <div className="pizza-grid">
            {filteredPizzas.map((pizza) => (
              <article className="pizza-card" key={pizza._id}>
                <span className="pizza-tag">{pizza.category}</span>
                <div className="pizza-image">🍕</div>
                <h3>{pizza.name}</h3>
                <p>{pizza.description}</p>

                <div className="pizza-card-bottom">
                  <strong>₹{pizza.price}</strong>
                  <button onClick={() => addToCart(pizza)}>
                    Add +
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="custom-section" id="about">
          <div>
            <p className="eyebrow">YOUR PIZZA, YOUR RULES</p>
            <h2>Create Your Own Pizza</h2>
            <p>
              Choose your base, sauce, cheese and vegetables.
              Build a pizza that is completely yours.
            </p>
          </div>
          <button onClick={() => alert("Custom pizza builder is coming next!")}>
            Start Building →
          </button>
        </section>
      </main>

      <footer>
        <p>🍕 PizzaHub — Made for pizza lovers.</p>
        <p>Pizza Delivery Full-Stack Application</p>
      </footer>

      {showCart && (
        <div className="modal-backdrop">
          <div className="modal">
            <button
              className="close-button"
              onClick={() => setShowCart(false)}
            >
              ✕
            </button>

            <h2>Your Shopping Cart 🛒</h2>

            {cart.length === 0 && <p>Your cart is empty.</p>}

            {cart.map((item) => (
              <div key={item._id}>
                <h3>{item.name}</h3>
                <p>₹{item.price} × {item.quantity}</p>

                <button onClick={() => changeQuantity(item._id, -1)}>
                  −
                </button>

                <strong> {item.quantity} </strong>

                <button onClick={() => changeQuantity(item._id, 1)}>
                  +
                </button>
              </div>
            ))}

            <h3>Total: ₹{totalPrice}</h3>

            <button
              className="primary-button"
              disabled={cart.length === 0}
              onClick={() => {
                setShowCart(false);
                openAuth("login");
              }}
            >
              Continue to Login
            </button>
          </div>
        </div>
      )}

      {showLogin && (
        <div className="modal-backdrop">
          <div className="modal">
            <button
              className="close-button"
              onClick={() => setShowLogin(false)}
            >
              ✕
            </button>

            <h2>
              {authMode === "register" && "Create Your Account"}
              {authMode === "login" && "Welcome to PizzaHub!"}
              {authMode === "forgot" && "Forgot Password?"}
              {authMode === "reset" && "Create New Password"}
            </h2>

            {authMessage && (
              <p style={{ color: "green" }}>{authMessage}</p>
            )}

            {authError && (
              <p style={{ color: "red" }}>{authError}</p>
            )}

            <form onSubmit={handleAuth}>
              {authMode === "register" && (
                <input
                  type="text"
                  placeholder="Your full name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              )}

              {authMode !== "reset" && (
                <input
                  type="email"
                  placeholder="Email address"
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
                    authMode === "reset" ? "New password" : "Password"
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={8}
                  required
                />
              )}

              {(authMode === "register" || authMode === "reset") && (
                <input
                  type="password"
                  placeholder="Confirm password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  minLength={8}
                  required
                />
              )}

              <button
                type="submit"
                className="primary-button"
                disabled={authLoading}
              >
                {authLoading
                  ? "Please wait..."
                  : authMode === "register"
                  ? "Register"
                  : authMode === "login"
                  ? "Login"
                  : authMode === "forgot"
                  ? "Send Reset Link"
                  : "Reset Password"}
              </button>
            </form>

            {authMode === "login" && (
              <>
                <p>
                  Don't have an account?{" "}
                  <button onClick={() => openAuth("register")}>
                    Register
                  </button>
                </p>
                <button onClick={() => openAuth("forgot")}>
                  Forgot Password?
                </button>
              </>
            )}

            {authMode === "register" && (
              <p>
                Already registered?{" "}
                <button onClick={() => openAuth("login")}>
                  Login
                </button>
              </p>
            )}

            {(authMode === "forgot" || authMode === "reset") && (
              <button onClick={() => openAuth("login")}>
                Back to Login
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

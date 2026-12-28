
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

  useEffect(() => {
    async function loadPizzas() {
      try {
        const response = await API.get("/pizzas");
        setPizzas(response.data.pizzas || []);
      } catch (err) {
        setError("Unable to load pizzas. Please try again.");
      } finally {
        setLoading(false);
      }
    }

    loadPizzas();
  }, []);

  const filteredPizzas = useMemo(() => {
    return pizzas.filter((pizza) => {
      const matchesSearch =
        pizza.name.toLowerCase().includes(search.toLowerCase());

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
          <button
            className="login-button"
            onClick={() => setShowLogin(true)}
          >
            Login / Register
          </button>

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
                setShowLogin(true);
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

            <h2>Welcome to PizzaHub!</h2>
            <p>Customer login and registration will be connected next.</p>

            <button
              className="primary-button"
              onClick={() => setShowLogin(false)}
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

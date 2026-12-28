
import React, { useState } from "react";

const pizzas = [
  {
    name: "Margherita",
    description: "Classic cheese, fresh tomato and basil.",
    price: 199,
    emoji: "🍕",
    tag: "Classic"
  },
  {
    name: "Farmhouse",
    description: "Onion, capsicum, tomato and golden cheese.",
    price: 299,
    emoji: "🍄",
    tag: "Popular"
  },
  {
    name: "Paneer Delight",
    description: "Spiced paneer, vegetables and creamy sauce.",
    price: 349,
    emoji: "🧀",
    tag: "Special"
  }
];

export default function App() {
  const [selectedPizza, setSelectedPizza] = useState(null);
  const [showLogin, setShowLogin] = useState(false);

  return (
    <div className="app">
      <header className="navbar">
        <a className="brand" href="#">
          🍕 Pizza<span>Hub</span>
        </a>

        <nav>
          <a href="#home">Home</a>
          <a href="#menu">Our Menu</a>
          <a href="#about">About</a>
        </nav>

        <button
          className="login-button"
          onClick={() => setShowLogin(true)}
        >
          Login / Register
        </button>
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
              Create your favourite pizza, choose your toppings
              and enjoy every delicious bite.
            </p>
            <a className="primary-button" href="#menu">
              Explore Our Menu →
            </a>
          </div>

          <div className="hero-pizza" aria-label="Pizza illustration">
            🍕
          </div>
        </section>

        <section className="menu-section" id="menu">
          <div className="section-heading">
            <p className="eyebrow">MADE WITH LOVE</p>
            <h2>Our Delicious Menu</h2>
            <p>Find your favourite slice.</p>
          </div>

          <div className="pizza-grid">
            {pizzas.map((pizza) => (
              <article className="pizza-card" key={pizza.name}>
                <span className="pizza-tag">{pizza.tag}</span>
                <div className="pizza-image">{pizza.emoji}</div>
                <h3>{pizza.name}</h3>
                <p>{pizza.description}</p>

                <div className="pizza-card-bottom">
                  <strong>₹{pizza.price}</strong>
                  <button onClick={() => setSelectedPizza(pizza)}>
                    Choose Pizza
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
          <button onClick={() => setSelectedPizza({ name: "Custom Pizza" })}>
            Start Building →
          </button>
        </section>
      </main>

      <footer>
        <p>🍕 PizzaHub — Made for pizza lovers.</p>
        <p>Pizza Delivery Full-Stack Application</p>
      </footer>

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
            <p>Customer login and registration will be connected to our backend.</p>
            <button
              className="primary-button"
              onClick={() => setShowLogin(false)}
            >
              Close
            </button>
          </div>
        </div>
      )}

      {selectedPizza && (
        <div className="modal-backdrop">
          <div className="modal">
            <button
              className="close-button"
              onClick={() => setSelectedPizza(null)}
            >
              ✕
            </button>
            <h2>{selectedPizza.name}</h2>
            <p>
              Our pizza builder and ordering system will be connected
              in the next development steps.
            </p>
            <button
              className="primary-button"
              onClick={() => setSelectedPizza(null)}
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

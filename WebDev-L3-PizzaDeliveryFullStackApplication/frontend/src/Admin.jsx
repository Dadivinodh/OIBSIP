import React, { useEffect, useState } from "react";
import API from "./api";

const emptyPizza = {
  name: "",
  description: "",
  image: "",
  price: "",
  category: "Vegetarian",
  available: true
};

export default function Admin() {
  const [admin, setAdmin] = useState(
    () => JSON.parse(localStorage.getItem("adminUser") || "null")
  );

  const [token, setToken] = useState(
    () => localStorage.getItem("adminToken") || ""
  );

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const [tab, setTab] = useState("menu");
  const [pizzas, setPizzas] = useState([]);
  const [orders, setOrders] = useState([]);
  const [inventory, setInventory] = useState([]);

  const [editingId, setEditingId] = useState(null);
  const [pizza, setPizza] = useState(emptyPizza);

  const [stock, setStock] = useState({
    name: "",
    category: "",
    quantity: "",
    unit: "pieces",
    lowStockThreshold: 5
  });

  const headers = {
    Authorization: `Bearer ${token}`
  };

  const loadDashboard = async () => {
    try {
      setLoading(true);
      setError("");

      const [pizzaResponse, orderResponse, inventoryResponse] =
        await Promise.all([
          API.get("/admin/pizzas", { headers }),
          API.get("/admin/orders", { headers }),
          API.get("/admin/inventory", { headers })
        ]);

      setPizzas(pizzaResponse.data);
      setOrders(orderResponse.data);
      setInventory(inventoryResponse.data);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to load admin dashboard."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token && admin?.role === "admin") {
      loadDashboard();
    }
  }, [token]);

  const login = async (e) => {
    e.preventDefault();

    setLoading(true);
    setError("");
    setMessage("");

    try {
      const response = await API.post("/auth/admin-login", {
        email,
        password
      });

      if (response.data.user?.role !== "admin") {
        throw new Error("Administrator access required.");
      }

      localStorage.setItem("adminToken", response.data.token);
      localStorage.setItem(
        "adminUser",
        JSON.stringify(response.data.user)
      );

      setToken(response.data.token);
      setAdmin(response.data.user);
      setPassword("");
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.message ||
        "Admin login failed."
      );
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    localStorage.removeItem("adminToken");
    localStorage.removeItem("adminUser");

    setToken("");
    setAdmin(null);
    setPizzas([]);
    setOrders([]);
    setInventory([]);
  };

  const savePizza = async (e) => {
    e.preventDefault();

    try {
      setLoading(true);
      setError("");
      setMessage("");

      const data = {
        ...pizza,
        price: Number(pizza.price)
      };

      if (editingId) {
        await API.put(
          `/admin/pizzas/${editingId}`,
          data,
          { headers }
        );

        setMessage("Pizza updated successfully!");
      } else {
        await API.post("/admin/pizzas", data, { headers });

        setMessage("New pizza added successfully!");
      }

      setPizza(emptyPizza);
      setEditingId(null);

      await loadDashboard();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to save pizza."
      );
    } finally {
      setLoading(false);
    }
  };

  const editPizza = (item) => {
    setPizza({
      name: item.name,
      description: item.description || "",
      image: item.image || "",
      price: item.price,
      category: item.category,
      available: item.available
    });

    setEditingId(item._id);
    setMessage("");
    setError("");

    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const removePizza = async (id) => {
    if (!window.confirm("Remove this pizza from the customer menu?")) {
      return;
    }

    try {
      await API.delete(`/admin/pizzas/${id}`, { headers });

      setMessage("Pizza removed from customer menu.");
      await loadDashboard();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to remove pizza."
      );
    }
  };

  const updateOrder = async (id, orderStatus) => {
    try {
      await API.patch(
        `/admin/orders/${id}/status`,
        { orderStatus },
        { headers }
      );

      setMessage("Order status updated!");
      await loadDashboard();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to update order."
      );
    }
  };

  const saveStock = async (e) => {
    e.preventDefault();

    try {
      setLoading(true);

      await API.post(
        "/admin/inventory",
        {
          ...stock,
          quantity: Number(stock.quantity),
          lowStockThreshold: Number(stock.lowStockThreshold)
        },
        { headers }
      );

      setMessage("Inventory updated successfully!");

      setStock({
        name: "",
        category: "",
        quantity: "",
        unit: "pieces",
        lowStockThreshold: 5
      });

      await loadDashboard();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to update inventory."
      );
    } finally {
      setLoading(false);
    }
  };

  const fieldStyle = {
    width: "100%",
    padding: "12px",
    margin: "7px 0 15px",
    border: "1px solid #cbd5e1",
    borderRadius: "8px",
    boxSizing: "border-box",
    fontSize: "15px",
    color: "#222222",
    background: "#ffffff"
  };

  const buttonStyle = {
    padding: "11px 17px",
    border: "none",
    borderRadius: "8px",
    background: "#e85d04",
    color: "#ffffff",
    cursor: "pointer",
    fontWeight: "bold"
  };

  const sectionStyle = {
    background: "#ffffff",
    color: "#222222",
    padding: "20px",
    borderRadius: "12px",
    marginBottom: "20px",
    boxShadow: "0 2px 10px rgba(0,0,0,0.05)"
  };

  const cardStyle = {
    background: "#ffffff",
    color: "#222222",
    padding: "16px",
    borderRadius: "12px",
    marginBottom: "12px",
    boxShadow: "0 2px 10px rgba(0,0,0,0.05)"
  };

  if (!admin || !token) {
    return (
      <div style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        background: "#fff4eb",
        color: "#222222",
        padding: "20px"
      }}>
        <form
          onSubmit={login}
          style={{
            background: "#ffffff",
            color: "#222222",
            padding: "30px",
            borderRadius: "16px",
            width: "100%",
            maxWidth: "380px",
            boxSizing: "border-box",
            boxShadow: "0 5px 25px #0001"
          }}
        >
          <h1 style={{ textAlign: "center", color: "#222222" }}>
            🍕 PizzaHub
          </h1>

          <h2 style={{ textAlign: "center", color: "#222222" }}>
            Admin Login
          </h2>

          <p style={{ textAlign: "center", color: "#666666" }}>
            Administrator access only
          </p>

          <label style={{ color: "#222222" }}>Email Address</label>
          <input
            style={fieldStyle}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Admin email"
            required
          />

          <label style={{ color: "#222222" }}>Password</label>
          <input
            style={fieldStyle}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Admin password"
            required
          />

          {error && (
            <p style={{ color: "#b42318" }}>{error}</p>
          )}

          <button
            type="submit"
            disabled={loading}
            style={{ ...buttonStyle, width: "100%" }}
          >
            {loading ? "Logging in..." : "Login as Admin"}
          </button>

          <p style={{
            textAlign: "center",
            marginTop: "20px",
            color: "#222222"
          }}>
            <a href="/" style={{ color: "#e85d04" }}>
              Back to Customer Website
            </a>
          </p>
        </form>
      </div>
    );
  }

  return (
    <div style={{
      minHeight: "100vh",
      background: "#f5f6fa",
      color: "#222222",
      fontFamily: "Arial, sans-serif"
    }}>
      <header style={{
        background: "#242424",
        color: "#ffffff",
        padding: "18px",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        flexWrap: "wrap",
        gap: "12px"
      }}>
        <h2 style={{ color: "#ffffff", margin: 0 }}>🍕 PizzaHub Admin</h2>

        <div style={{ color: "#ffffff" }}>
          <span style={{ marginRight: "12px", color: "#ffffff" }}>
            Hi, {admin.name}
          </span>

          <button
            style={buttonStyle}
            onClick={logout}
          >
            Logout
          </button>
        </div>
      </header>

      <main style={{
        maxWidth: "1100px",
        margin: "auto",
        padding: "20px",
        color: "#222222"
      }}>
        <h1 style={{ color: "#222222" }}>Admin Dashboard</h1>
        <p style={{ color: "#444444" }}>Manage your pizza business from here.</p>

        <div style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "10px",
          margin: "25px 0"
        }}>
          {[
            ["menu", "🍕 Menu"],
            ["orders", "📦 Orders"],
            ["inventory", "📊 Inventory"]
          ].map(([value, label]) => (
            <button
              key={value}
              onClick={() => setTab(value)}
              style={{
                ...buttonStyle,
                background: tab === value ? "#e85d04" : "#333333"
              }}
            >
              {label}
            </button>
          ))}
        </div>

        {message && (
          <p style={{ color: "#16803c", fontWeight: "bold" }}>
            {message}
          </p>
        )}

        {error && (
          <p style={{ color: "#b42318", fontWeight: "bold" }}>
            {error}
          </p>
        )}

        {loading && <p style={{ color: "#333333" }}>Loading...</p>}

        {tab === "menu" && (
          <>
            <section style={sectionStyle}>
              <h2 style={{ color: "#222222" }}>
                {editingId ? "Edit Pizza" : "Add New Pizza"}
              </h2>

              <form onSubmit={savePizza}>
                <label style={{ color: "#222222" }}>Pizza Name</label>
                <input
                  style={fieldStyle}
                  value={pizza.name}
                  onChange={(e) =>
                    setPizza({ ...pizza, name: e.target.value })
                  }
                  required
                />

                <label style={{ color: "#222222" }}>Description</label>
                <textarea
                  style={fieldStyle}
                  value={pizza.description}
                  onChange={(e) =>
                    setPizza({
                      ...pizza,
                      description: e.target.value
                    })
                  }
                />

                <label style={{ color: "#222222" }}>Image URL</label>
                <input
                  style={fieldStyle}
                  type="url"
                  value={pizza.image}
                  onChange={(e) =>
                    setPizza({ ...pizza, image: e.target.value })
                  }
                  placeholder="https://example.com/pizza.jpg"
                />

                <label style={{ color: "#222222" }}>Price (₹)</label>
                <input
                  style={fieldStyle}
                  type="number"
                  min="0"
                  step="0.01"
                  value={pizza.price}
                  onChange={(e) =>
                    setPizza({ ...pizza, price: e.target.value })
                  }
                  required
                />

                <label style={{ color: "#222222" }}>Category</label>
                <select
                  style={fieldStyle}
                  value={pizza.category}
                  onChange={(e) =>
                    setPizza({
                      ...pizza,
                      category: e.target.value
                    })
                  }
                >
                  <option>Vegetarian</option>
                  <option>Non-Vegetarian</option>
                </select>

                <label style={{ color: "#222222" }}>
                  <input
                    type="checkbox"
                    checked={pizza.available}
                    onChange={(e) =>
                      setPizza({
                        ...pizza,
                        available: e.target.checked
                      })
                    }
                  />
                  {" "}Available to customers
                </label>

                <div style={{ marginTop: "18px" }}>
                  <button
                    style={buttonStyle}
                    type="submit"
                    disabled={loading}
                  >
                    {editingId ? "Save Changes" : "Add Pizza"}
                  </button>

                  {editingId && (
                    <button
                      type="button"
                      style={{
                        ...buttonStyle,
                        background: "#555555",
                        marginLeft: "10px"
                      }}
                      onClick={() => {
                        setEditingId(null);
                        setPizza(emptyPizza);
                      }}
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>
            </section>

            <h2 style={{ color: "#222222" }}>Pizza Menu ({pizzas.length})</h2>

            {pizzas.map((item) => (
              <div key={item._id} style={{
                ...cardStyle,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "12px"
              }}>
                <div>
                  <h3 style={{ color: "#222222" }}>{item.name}</h3>
                  <p style={{ color: "#444444" }}>₹{item.price} · {item.category}</p>
                  <p style={{ color: "#444444" }}>
                    {item.available ? "🟢 Available" : "🔴 Unavailable"}
                  </p>
                </div>

                <div style={{
                  display: "flex",
                  gap: "8px",
                  flexWrap: "wrap"
                }}>
                  <button
                    style={buttonStyle}
                    onClick={() => editPizza(item)}
                  >
                    Edit
                  </button>

                  <button
                    style={{
                      ...buttonStyle,
                      background: "#b42318"
                    }}
                    onClick={() => removePizza(item._id)}
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </>
        )}

        {tab === "orders" && (
          <>
            <h2 style={{ color: "#222222" }}>Customer Orders ({orders.length})</h2>

            {orders.map((order) => (
              <div key={order._id} style={cardStyle}>
                <h3 style={{ color: "#222222" }}>
                  Order #{order._id.slice(-8)}
                </h3>

                <p style={{ color: "#444444" }}>Customer: {order.user?.name || "Unknown"}</p>
                <p style={{ color: "#444444" }}>Email: {order.user?.email || "Unknown"}</p>
                <p style={{ color: "#444444" }}>Total: ₹{order.totalAmount}</p>
                <p style={{ color: "#444444" }}>Payment: {order.paymentStatus}</p>
                <p style={{ color: "#444444" }}>Address: {order.deliveryAddress}</p>

                <h4 style={{ color: "#222222" }}>Items</h4>

                {order.items.map((item, index) => (
                  <p key={item._id || index} style={{ color: "#444444" }}>
                    {item.name} × {item.quantity}
                  </p>
                ))}

                <label style={{ color: "#222222" }}>Update delivery status</label>

                <select
                  style={fieldStyle}
                  value={order.orderStatus}
                  onChange={(e) =>
                    updateOrder(order._id, e.target.value)
                  }
                >
                  {[
                    "Order Received",
                    "In Kitchen",
                    "Sent to Delivery",
                    "Delivered",
                    "Cancelled"
                  ].map((status) => (
                    <option key={status}>{status}</option>
                  ))}
                </select>
              </div>
            ))}
          </>
        )}

        {tab === "inventory" && (
          <>
            <h2 style={{ color: "#222222" }}>Inventory Management</h2>

            <form onSubmit={saveStock} style={sectionStyle}>
              <h3 style={{ color: "#222222" }}>Add or Update Stock</h3>

              <label style={{ color: "#222222" }}>Ingredient Name</label>
              <input
                style={fieldStyle}
                value={stock.name}
                onChange={(e) =>
                  setStock({ ...stock, name: e.target.value })
                }
                required
              />

              <label style={{ color: "#222222" }}>Category</label>
              <input
                style={fieldStyle}
                value={stock.category}
                onChange={(e) =>
                  setStock({ ...stock, category: e.target.value })
                }
                required
              />

              <label style={{ color: "#222222" }}>Quantity</label>
              <input
                style={fieldStyle}
                type="number"
                min="0"
                value={stock.quantity}
                onChange={(e) =>
                  setStock({ ...stock, quantity: e.target.value })
                }
                required
              />

              <label style={{ color: "#222222" }}>Unit</label>
              <input
                style={fieldStyle}
                value={stock.unit}
                onChange={(e) =>
                  setStock({ ...stock, unit: e.target.value })
                }
              />

              <label style={{ color: "#222222" }}>Low Stock Alert Threshold</label>
              <input
                style={fieldStyle}
                type="number"
                min="0"
                value={stock.lowStockThreshold}
                onChange={(e) =>
                  setStock({
                    ...stock,
                    lowStockThreshold: e.target.value
                  })
                }
              />

              <button
                style={buttonStyle}
                type="submit"
                disabled={loading}
              >
                Save Stock
              </button>
            </form>

            <h3 style={{ color: "#222222" }}>Current Inventory</h3>

            {inventory.map((item) => (
              <div key={item._id} style={cardStyle}>
                <strong style={{ color: "#222222" }}>{item.name}</strong>
                <p style={{ color: "#444444" }}>Category: {item.category}</p>
                <p style={{ color: "#444444" }}>Quantity: {item.quantity} {item.unit}</p>

                <p style={{
                  color:
                    item.quantity <= item.lowStockThreshold
                      ? "#b42318"
                      : "#16803c"
                }}>
                  {item.quantity <= item.lowStockThreshold
                    ? "⚠️ Low Stock"
                    : "Stock Available"}
                </p>
              </div>
            ))}
          </>
        )}

        <button
          style={{ ...buttonStyle, marginTop: "20px" }}
          onClick={loadDashboard}
          disabled={loading}
        >
          Refresh Dashboard
        </button>
      </main>
    </div>
  );
}

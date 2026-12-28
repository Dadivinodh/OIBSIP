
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
    border: "1px solid #ddd",
    borderRadius: "8px",
    boxSizing: "border-box",
    fontSize: "15px"
  };

  const buttonStyle = {
    padding: "11px 17px",
    border: "none",
    borderRadius: "8px",
    background: "#e85d04",
    color: "white",
    cursor: "pointer",
    fontWeight: "bold"
  };

  if (!admin || !token) {
    return (
      <div style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        background: "#fff4eb",
        padding: "20px"
      }}>
        <form
          onSubmit={login}
          style={{
            background: "white",
            padding: "30px",
            borderRadius: "16px",
            width: "100%",
            maxWidth: "380px",
            boxSizing: "border-box",
            boxShadow: "0 5px 25px #0001"
          }}
        >
          <h1 style={{ textAlign: "center" }}>
            🍕 PizzaHub
          </h1>

          <h2 style={{ textAlign: "center" }}>
            Admin Login
          </h2>

          <p style={{ textAlign: "center", color: "#777" }}>
            Administrator access only
          </p>

          <label>Email Address</label>
          <input
            style={fieldStyle}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Admin email"
            required
          />

          <label>Password</label>
          <input
            style={fieldStyle}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Admin password"
            required
          />

          {error && (
            <p style={{ color: "red" }}>{error}</p>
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
            marginTop: "20px"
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
      fontFamily: "Arial, sans-serif"
    }}>
      <header style={{
        background: "#242424",
        color: "white",
        padding: "18px",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        flexWrap: "wrap",
        gap: "12px"
      }}>
        <h2>🍕 PizzaHub Admin</h2>

        <div>
          <span style={{ marginRight: "12px" }}>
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
        padding: "20px"
      }}>
        <h1>Admin Dashboard</h1>
        <p>Manage your pizza business from here.</p>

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
                background: tab === value ? "#e85d04" : "#333"
              }}
            >
              {label}
            </button>
          ))}
        </div>

        {message && (
          <p style={{ color: "green", fontWeight: "bold" }}>
            {message}
          </p>
        )}

        {error && (
          <p style={{ color: "red", fontWeight: "bold" }}>
            {error}
          </p>
        )}

        {loading && <p>Loading...</p>}

        {tab === "menu" && (
          <>
            <section style={{
              background: "white",
              padding: "20px",
              borderRadius: "12px",
              marginBottom: "25px"
            }}>
              <h2>
                {editingId ? "Edit Pizza" : "Add New Pizza"}
              </h2>

              <form onSubmit={savePizza}>
                <label>Pizza Name</label>
                <input
                  style={fieldStyle}
                  value={pizza.name}
                  onChange={(e) =>
                    setPizza({ ...pizza, name: e.target.value })
                  }
                  required
                />

                <label>Description</label>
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

                <label>Image URL</label>
                <input
                  style={fieldStyle}
                  type="url"
                  value={pizza.image}
                  onChange={(e) =>
                    setPizza({ ...pizza, image: e.target.value })
                  }
                  placeholder="https://example.com/pizza.jpg"
                />

                <label>Price (₹)</label>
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

                <label>Category</label>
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

                <label>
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
                        background: "#555",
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

            <h2>Pizza Menu ({pizzas.length})</h2>

            {pizzas.map((item) => (
              <div
                key={item._id}
                style={{
                  background: "white",
                  padding: "16px",
                  borderRadius: "12px",
                  marginBottom: "12px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "12px"
                }}
              >
                <div>
                  <h3>{item.name}</h3>
                  <p>₹{item.price} · {item.category}</p>
                  <p>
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
            <h2>Customer Orders ({orders.length})</h2>

            {orders.map((order) => (
              <div
                key={order._id}
                style={{
                  background: "white",
                  padding: "18px",
                  borderRadius: "12px",
                  marginBottom: "15px"
                }}
              >
                <h3>Order #{order._id.slice(-8)}</h3>

                <p>Customer: {order.user?.name || "Unknown"}</p>
                <p>Email: {order.user?.email || "Unknown"}</p>
                <p>Total: ₹{order.totalAmount}</p>
                <p>Payment: {order.paymentStatus}</p>
                <p>Address: {order.deliveryAddress}</p>

                <h4>Items</h4>

                {order.items.map((item, index) => (
                  <p key={item._id || index}>
                    {item.name} × {item.quantity}
                  </p>
                ))}

                <label>Update delivery status</label>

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
            <h2>Inventory Management</h2>

            <form
              onSubmit={saveStock}
              style={{
                background: "white",
                padding: "20px",
                borderRadius: "12px",
                marginBottom: "20px"
              }}
            >
              <h3>Add or Update Stock</h3>

              <label>Ingredient Name</label>
              <input
                style={fieldStyle}
                value={stock.name}
                onChange={(e) =>
                  setStock({ ...stock, name: e.target.value })
                }
                required
              />

              <label>Category</label>
              <input
                style={fieldStyle}
                value={stock.category}
                onChange={(e) =>
                  setStock({ ...stock, category: e.target.value })
                }
                required
              />

              <label>Quantity</label>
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

              <label>Unit</label>
              <input
                style={fieldStyle}
                value={stock.unit}
                onChange={(e) =>
                  setStock({ ...stock, unit: e.target.value })
                }
              />

              <label>Low Stock Alert Threshold</label>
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

            <h3>Current Inventory</h3>

            {inventory.map((item) => (
              <div
                key={item._id}
                style={{
                  background: "white",
                  padding: "15px",
                  borderRadius: "10px",
                  marginBottom: "10px"
                }}
              >
                <strong>{item.name}</strong>
                <p>Category: {item.category}</p>
                <p>Quantity: {item.quantity} {item.unit}</p>

                <p style={{
                  color:
                    item.quantity <= item.lowStockThreshold
                      ? "red"
                      : "green"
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

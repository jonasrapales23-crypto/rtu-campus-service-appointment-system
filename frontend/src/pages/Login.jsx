import { useState } from "react";
import Navbar from "../navbar/Navbar.jsx";
import Footer from "../components/Footer.jsx";
import "../styles/Login.css";

export default function Login() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  // Visibility toggle states
  const [revealPass, setRevealPass] = useState(false);
  const [revealResetPass, setRevealResetPass] = useState(false);

  // Password recovery workflow state mappers
  const [showForgot, setShowForgot] = useState(false);
  const [resetId, setResetId] = useState("");
  const [resetEmail, setResetEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [resetMessage, setResetMessage] = useState("");

  async function handleLogin(event) {
    event.preventDefault();
    setMessage("");

    if (!username.trim() || !password) {
      setMessage("Please enter your credentials.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL || "http://localhost:5000"}/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Authentication failed.");

      localStorage.setItem("userRole", data.role);
      localStorage.setItem("userOffice", data.officeCode || "");
      localStorage.setItem("profileName", data.user.name);
      localStorage.setItem("studentNumber", data.user.studentNumber || "");

      if (data.role === "student") {
        window.location.href = "/home";
      } else {
        const officePath = String(data.officeCode).toLowerCase();
        window.location.href = `/${officePath}-admin`;
      }
    } catch (err) {
      setMessage(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleResetPassword(event) {
    event.preventDefault();
    setResetMessage("");
    setLoading(true);

    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL || "http://localhost:5000"}/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentNumber: resetId.trim(), email: resetEmail.trim(), newPassword })
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Failed to update security parameters.");

      setResetMessage("Password reset successful! You can now log in.");
      setTimeout(() => { setShowForgot(false); setResetMessage(""); }, 2000);
    } catch (err) {
      setResetMessage(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="site-shell">
      <Navbar />

      <main className="login-main">
        {!showForgot ? (
          <section className="login-card" aria-labelledby="login-heading">
            <h1 id="login-heading">Sign in</h1>

            <form onSubmit={handleLogin}>
              <div className="input-group">
                <label htmlFor="username">Student ID or Admin Username</label>
                <input
                  id="username"
                  type="text"
                  placeholder="e.g. 2024-00123"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  disabled={loading}
                />
              </div>

              <div className="input-group">
                <label htmlFor="password">Password</label>
                <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
                  <input
                    id="password"
                    type={revealPass ? "text" : "password"}
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    disabled={loading}
                    style={{ width: "100%", paddingRight: "45px" }}
                  />
                  <button
                    type="button"
                    onClick={() => setRevealPass(!revealPass)}
                    style={{ position: "absolute", right: "10px", background: "none", border: "none", color: "#6b7280", cursor: "pointer", fontSize: "12px", fontWeight: "bold" }}
                  >
                    {revealPass ? "HIDE" : "SHOW"}
                  </button>
                </div>
              </div>

              {message && <p className="form-message" role="status">{message}</p>}

              <button className="login-button" type="submit" disabled={loading}>
                {loading ? "Signing in..." : "Login"}
              </button>
              
              <div style={{ display: "flex", justifyContent: "space-between", marginTop: "15px", fontSize: "12px" }}>
                <p className="register-prompt" style={{ margin: 0 }}>
                  No account yet? <a href="/register">Register</a>
                </p>
                <button 
                  type="button" 
                  onClick={() => { setShowForgot(true); setMessage(""); }} 
                  style={{ background: "none", border: "none", color: "#2442c5", cursor: "pointer", textDecoration: "underline", padding: 0 }}
                >
                  Forgot password?
                </button>
              </div>
            </form>
          </section>
        ) : (
          <section className="login-card" aria-labelledby="forgot-heading">
            <h1 id="forgot-heading">Reset Password</h1>

            <form onSubmit={handleResetPassword}>
              <div className="input-group">
                <label>Student Number</label>
                <input type="text" placeholder="e.g. 2024-00123" required value={resetId} onChange={e => setResetId(e.target.value)} disabled={loading} />
              </div>

              <div className="input-group">
                <label>Registered Personal Email</label>
                <input type="email" placeholder="username@email.com" required value={resetEmail} onChange={e => setResetEmail(e.target.value)} disabled={loading} />
              </div>

              <div className="input-group">
                <label>New Secure Password</label>
                <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
                  <input 
                    type={revealResetPass ? "text" : "password"} 
                    placeholder="Min 8 characters" 
                    minLength={8} 
                    required 
                    value={newPassword} 
                    onChange={e => setNewPassword(e.target.value)} 
                    disabled={loading} 
                    style={{ width: "100%", paddingRight: "45px" }}
                  />
                  <button
                    type="button"
                    onClick={() => setRevealResetPass(!revealResetPass)}
                    style={{ position: "absolute", right: "10px", background: "none", border: "none", color: "#6b7280", cursor: "pointer", fontSize: "12px", fontWeight: "bold" }}
                  >
                    {revealResetPass ? "HIDE" : "SHOW"}
                  </button>
                </div>
              </div>

              {resetMessage && <p className="form-message" role="status" style={{ fontWeight: "bold" }}>{resetMessage}</p>}

              <div style={{ display: "flex", gap: "10px", marginTop: "20px" }}>
                <button type="button" className="login-button" style={{ background: "#6b7280" }} onClick={() => setShowForgot(false)}>Cancel</button>
                <button type="submit" className="login-button" disabled={loading}>{loading ? "Updating..." : "Reset Password"}</button>
              </div>
            </form>
          </section>
        )}
      </main>

      <Footer />
    </div>
  );
}
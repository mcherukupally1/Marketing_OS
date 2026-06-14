import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

const companies = [
  { id: "nike", label: "Nike" },
  { id: "tesla", label: "Tesla" },
  { id: "netflix", label: "Netflix" }
];

const roles = [
  "CMO",
  "Campaign Manager",
  "Customer Analyst",
  "Marketing Mix Analyst",
  "Attribution Analyst",
  "Content Strategist",
  "Admin"
];

function api(path, options = {}) {
  const token = localStorage.getItem("mos_token");
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  };

  return fetch(path, { ...options, headers }).then(async response => {
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || "Request failed");
    return data;
  });
}

function App() {
  const [mode, setMode] = useState("login");
  const [session, setSession] = useState(null);
    const [showPassword, setShowPassword] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", password: "", confirmPassword: "", company: "", role: "" });
  const [status, setStatus] = useState("Checking session...");

  const inferredCompany = session?.company || companies.find(item => form.email.toLowerCase().includes(item.id))?.id || form.company;
  const loginThemeCompany = "";

  useEffect(() => {
    document.body.dataset.company = session ? inferredCompany : loginThemeCompany;
  }, [inferredCompany, session]);

  useEffect(() => {
    if (!localStorage.getItem("mos_token")) {
      setStatus("");
      return;
    }
    api("/api/auth/me")
      .then(data => {
        setSession(data.user);
        setStatus("");
      })
      .catch(() => {
        localStorage.removeItem("mos_token");
        setStatus("");
      });
  }, []);

  const title = useMemo(() => {
    if (mode === "forgot") return "Reset Password";
    return mode === "login" ? "Welcome Back" : "Create Operator";
  }, [mode]);

  async function submit(event) {
    event.preventDefault();
    if (mode === "forgot" && form.password !== form.confirmPassword) {
      setStatus("Passwords do not match");
      return;
    }
    setStatus(mode === "login" ? "Signing in..." : mode === "forgot" ? "Updating password..." : "Creating account...");
    try {
      const endpoint = mode === "login"
        ? "/api/auth/login"
        : mode === "forgot"
          ? "/api/auth/forgot-password"
          : "/api/auth/register";
      const payload = mode === "login" || mode === "forgot"
        ? { email: form.email, password: form.password }
        : { name: form.name, email: form.email, password: form.password, company: form.company, role: form.role };
      const data = await api(endpoint, { method: "POST", body: JSON.stringify(payload) });
      if (mode === "forgot") {
        setMode("login");
        setForm({ ...form, password: "", confirmPassword: "" });
        setStatus(data.message || "Password updated. Please login.");
        return;
      }
      localStorage.setItem("mos_token", data.token);
      setSession(data.user);
      setStatus("");
    } catch (error) {
      setStatus(error.message);
    }
  }

  function logout() {
    localStorage.removeItem("mos_token");
    setSession(null);
    setMode("login");
  }

  if (session) {
    return (
      <div className="dashboard-shell">
        <iframe className="dashboard-frame" title="AI Marketing Operating System dashboard" src="/dashboard.html" />
      </div>
    );
  }

  return (
    <main className="auth-shell" data-company={loginThemeCompany}>
      <section className="auth-panel">
        <div className="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
            <path d="M4 15c4-8 9-10 16-7-5 1-8 4-11 9-2 .5-3.5 0-5-2z" />
          </svg>
        </div>
        <div className="auth-copy">
          <p>Enterprise AI Command Center</p>
          <h1>{title}</h1>
          {/* <span>Company and dashboard access are assigned by the user record for privacy.</span> */}
        </div>

        <form className="auth-form" onSubmit={submit}>
          {mode === "register" && (
            <>
              <label>
                Name
                <input value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} required />
              </label>
              <label>
                Role
                <select value={form.role} onChange={event => setForm({ ...form, role: event.target.value })}>
                  {roles.map(role => <option key={role}>{role}</option>)}
                </select>
              </label>
              <label>
                Company
                <select value={form.company} onChange={event => setForm({ ...form, company: event.target.value })}>
                  {companies.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
                </select>
              </label>
            </>
          )}
          <label>
            Email
            <input type="email" value={form.email} onChange={event => setForm({ ...form, email: event.target.value })} required />
          </label>
          {/* <label>
            {mode === "forgot" ? "New Password" : "Password"}
            <input type="password" value={form.password} onChange={event => setForm({ ...form, password: event.target.value })} required minLength={8} />
          </label> */}

          <label>
  {mode === "forgot" ? "New Password" : "Password"}

  <div className="password-field">
    <input
      type={showPassword ? "text" : "password"}
      value={form.password}
      onChange={(event) =>
        setForm({ ...form, password: event.target.value })
      }
      required
      minLength={8}
    />

    <button
      type="button"
      className="password-toggle"
      onClick={() => setShowPassword(!showPassword)}
      aria-label={showPassword ? "Hide password" : "Show password"}
    >
      {showPassword ? (
        <svg
          viewBox="0 0 24 24"
          width="20"
          height="20"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20C7 20 2.73 16.89 1 12c.92-2.6 2.62-4.84 4.84-6.4" />
          <path d="M9.9 4.24A10.94 10.94 0 0 1 12 4c5 0 9.27 3.11 11 8a11.82 11.82 0 0 1-4.08 5.38" />
          <line x1="1" y1="1" x2="23" y2="23" />
          <path d="M9.88 9.88A3 3 0 0 0 14.12 14.12" />
        </svg>
      ) : (
        <svg
          viewBox="0 0 24 24"
          width="20"
          height="20"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="M1 12S5 4 12 4s11 8 11 8-4 8-11 8S1 12 1 12z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      )}
    </button>
  </div>
</label>
          {mode === "forgot" && (
            <label>
              Confirm Password
              <input type="password" value={form.confirmPassword} onChange={event => setForm({ ...form, confirmPassword: event.target.value })} required minLength={8} />
            </label>
          )}
          <button className="primary-action" type="submit">{mode === "login" ? "Login" : mode === "forgot" ? "Update Password" : "Register"}</button>
        </form>

        <div className="auth-switch">
          {mode === "login" ? (
            <>
              <button type="button" onClick={() => setMode("register")}>Need an account? Register</button>
              <button type="button" onClick={() => setMode("forgot")}>Forgot password?</button>
            </>
          ) : (
            <button type="button" onClick={() => setMode("login")}>Already registered? Login</button>
          )}
          {status && <span>{status}</span>}
        </div>
      </section>
    </main>
  );
}

createRoot(document.getElementById("root")).render(<App />);

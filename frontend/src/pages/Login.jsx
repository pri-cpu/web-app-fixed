import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { toast } from "sonner";

const AUTH_BG =
  "https://static.prod-images.emergentagent.com/jobs/fe5a27fe-5d06-48b0-986d-6b8c78527a85/images/aaf82a58dfa1d23d2bbb57ee8e33d23b78dd71115e5b3cb0db23da3262366c43.png";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setLoading(true);
    const res = await login(email, password);
    setLoading(false);
    if (res.ok) {
      toast.success("Welcome back!");
      navigate("/dashboard");
    } else {
      toast.error(res.error || "Login failed");
    }
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-2">
      <div
        className="hidden lg:block bg-cover bg-center border-r-2 border-black"
        style={{ backgroundImage: `url(${AUTH_BG})` }}
        data-testid="auth-hero"
      />
      <div className="flex items-center justify-center p-6 sm:p-12 bg-dot-grid">
        <div className="w-full max-w-md nb-card p-8 sm:p-10" data-testid="login-form-card">
          <div className="mb-8">
            <div className="nb-badge bg-[var(--tf-secondary)] mb-4">TaskFlow</div>
            <h1 className="text-4xl sm:text-5xl font-black tracking-tighter">Welcome back.</h1>
            <p className="text-sm text-[var(--tf-muted)] mt-2">
              Log in to manage projects, tasks, and your team.
            </p>
          </div>
          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider mb-1">Email</label>
              <input
                type="email"
                required
                className="nb-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                data-testid="login-email-input"
                autoComplete="email"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider mb-1">Password</label>
              <input
                type="password"
                required
                className="nb-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                data-testid="login-password-input"
                autoComplete="current-password"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="nb-btn w-full justify-center"
              data-testid="login-submit-button"
            >
              {loading ? "Logging in…" : "Log in"}
            </button>
          </form>
          <div className="mt-6 text-sm">
            Don&apos;t have an account?{" "}
            <Link to="/register" className="font-bold underline decoration-2" data-testid="go-register-link">
              Sign up
            </Link>
          </div>
          <div className="mt-6 pt-4 border-t-2 border-dashed border-black/20 text-xs text-[var(--tf-muted)]">
            Admin demo: <span className="font-bold">admin@taskflow.com / admin123</span>
          </div>
        </div>
      </div>
    </div>
  );
}

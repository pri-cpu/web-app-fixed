import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { toast } from "sonner";

const AUTH_BG =
  "https://static.prod-images.emergentagent.com/jobs/fe5a27fe-5d06-48b0-986d-6b8c78527a85/images/aaf82a58dfa1d23d2bbb57ee8e33d23b78dd71115e5b3cb0db23da3262366c43.png";

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setLoading(true);
    const res = await register(email, password, name);
    setLoading(false);
    if (res.ok) {
      toast.success("Account created!");
      navigate("/dashboard");
    } else {
      toast.error(res.error || "Signup failed");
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
        <div className="w-full max-w-md nb-card p-8 sm:p-10" data-testid="register-form-card">
          <div className="mb-8">
            <div className="nb-badge bg-[var(--tf-accent2)] mb-4">Get started</div>
            <h1 className="text-4xl sm:text-5xl font-black tracking-tighter">Make things happen.</h1>
            <p className="text-sm text-[var(--tf-muted)] mt-2">
              Create your TaskFlow account and ship your next project.
            </p>
          </div>
          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider mb-1">Full name</label>
              <input
                type="text"
                required
                className="nb-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ada Lovelace"
                data-testid="register-name-input"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider mb-1">Email</label>
              <input
                type="email"
                required
                className="nb-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                data-testid="register-email-input"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider mb-1">
                Password (min 6 chars)
              </label>
              <input
                type="password"
                required
                minLength={6}
                className="nb-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                data-testid="register-password-input"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="nb-btn nb-btn-mint w-full justify-center"
              data-testid="register-submit-button"
            >
              {loading ? "Creating account…" : "Create account"}
            </button>
          </form>
          <div className="mt-6 text-sm">
            Already have an account?{" "}
            <Link to="/login" className="font-bold underline decoration-2" data-testid="go-login-link">
              Log in
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

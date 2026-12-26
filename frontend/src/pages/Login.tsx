import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Eye, EyeOff, Mail, Lock } from "lucide-react";
import { toast } from "sonner";
import API_BASE_URL from "@/config/api";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState({ email: "", password: "" });
  const [loginError, setLoginError] = useState("");
  const navigate = useNavigate();
  const location = useLocation();
  const prefersReducedMotion = useReducedMotion();

  const validateEmail = (value: string): boolean => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(value);
  };

  const validateForm = (): boolean => {
    const newErrors = { email: "", password: "" };
    let isValid = true;

    if (!email) {
      newErrors.email = "Email is required";
      isValid = false;
    } else if (!validateEmail(email)) {
      newErrors.email = "Please enter a valid email address";
      isValid = false;
    }

    if (!password) {
      newErrors.password = "Password is required";
      isValid = false;
    } else if (password.length < 6) {
      newErrors.password = "Password must be at least 6 characters";
      isValid = false;
    }

    setErrors(newErrors);
    return isValid;
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();

    // Clear previous errors
    setErrors({ email: "", password: "" });
    setLoginError("");

    // Validate form
    if (!validateForm()) {
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch(`${API_BASE_URL}/users/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || data.error || "Login failed");
      }

      // Store auth data
      localStorage.setItem("tce_token", data.token);
      localStorage.setItem("tce_isAuthenticated", "true");
      localStorage.setItem("tce_user_email", data.user.email);
      localStorage.setItem("tce_user_role", data.user.role);
      localStorage.setItem("tce_user_id", data.user.id);
      localStorage.setItem("tce_user_club", data.user.clubName || "");
      window.dispatchEvent(new Event("storage"));

      // Show success toast
      toast.success("Login successful!", {
        description: `Welcome back, ${data.user.email}`,
      });

      setIsLoading(false);

      const from = location.state?.from;
      const dashboard = data.user.role === "student" ? "/student-dashboard" : "/organizer-dashboard";
      const allowed = ["/invite", "/profile", "/settings", dashboard];
      const returnToEvent = /^[/]events[/][a-f0-9]{24}$/i.test(from?.pathname || "");
      navigate(
        allowed.includes(from?.pathname) || returnToEvent
          ? { pathname: from.pathname, search: from.search, hash: from.hash }
          : dashboard,
        { replace: true },
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Please check your credentials and try again.";
      setIsLoading(false);
      setLoginError(message);
      toast.error("Login failed", {
        description: message,
      });
    }
  };

  const artworkPanelVariants = {
    hidden: {
      opacity: 0,
      x: prefersReducedMotion ? 0 : 120,
    },
    visible: {
      opacity: 1,
      x: 0,
      transition: {
        duration: prefersReducedMotion ? 0 : 0.75,
        ease: [0.22, 1, 0.36, 1] as const,
      },
    },
  };

  const formContainerVariants = {
    hidden: { opacity: 0, y: prefersReducedMotion ? 0 : 20 },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: prefersReducedMotion ? 0 : 0.5,
        staggerChildren: prefersReducedMotion ? 0 : 0.1,
        delayChildren: prefersReducedMotion ? 0 : 0.15,
      },
    },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: prefersReducedMotion ? 0 : 16 },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: prefersReducedMotion ? 0 : 0.45,
        ease: "easeOut" as const,
      },
    },
  };

  return (
    <main className="min-h-screen grid grid-cols-1 md:grid-cols-[3fr_2fr] bg-gray-100 overflow-x-hidden">
      {/* Right Artwork Panel (stacks on top on mobile) */}
      <motion.div
        variants={artworkPanelVariants}
        initial="hidden"
        animate="visible"
        className="order-1 md:order-2 bg-[url('/tce-bg.png')] bg-cover bg-center text-white flex flex-col justify-start items-start min-h-[220px] md:min-h-screen pt-12 pb-10 px-8 md:pt-20 md:px-12 md:pb-0"
      >
        <motion.h1
          variants={itemVariants}
          initial="hidden"
          animate="visible"
          transition={{ delay: prefersReducedMotion ? 0 : 0.2 }}
          className="mb-4 text-left"
        >
          <span className="block text-lg md:text-xl font-medium text-red-200">
            Welcome to
          </span>
          <span className="block text-3xl md:text-4xl font-bold leading-tight">
            Thiagarajar College of Engineering
          </span>
        </motion.h1>
      </motion.div>

      {/* Left Form Panel */}
      <div className="order-2 md:order-1 flex items-center justify-center bg-gray-50 px-6 py-10 md:px-8 md:py-12">
        <motion.div
          variants={formContainerVariants}
          initial="hidden"
          animate="visible"
          className="w-full max-w-lg space-y-8"
        >
          {/* TCE Accreditation Banner */}
          <motion.div variants={itemVariants} className="flex justify-center">
            <img
              src="/tce-banner.png"
              alt="TCE Accreditation Banner"
              className="w-full max-w-lg object-contain"
              onError={(e) => {
                e.currentTarget.style.display = "none";
              }}
            />
          </motion.div>

          {/* Login Card */}
          <Card
            className="rounded-xl border border-red-100/80 bg-white shadow-[0_20px_45px_-35px_rgba(127,29,29,0.65)]"
            whileHover={{ y: 0, boxShadow: "0 20px_45px -35px rgba(127,29,29,0.65)" }}
          >
            <CardHeader className="space-y-4 p-6 pb-4 sm:p-8 sm:pb-6">
              <motion.div variants={itemVariants} className="flex justify-center">
                <img
                  src="/tce-logo.png"
                  alt="TCE Logo"
                  className="w-20 h-20 object-contain"
                  onError={(e) => {
                    e.currentTarget.style.display = "none";
                  }}
                />
              </motion.div>

              <motion.div variants={itemVariants} className="space-y-1">
                <CardTitle className="text-center text-3xl font-semibold text-red-900">
                  Welcome to TCE Connect
                </CardTitle>
                <p className="text-center text-sm text-red-800/80">
                  Sign in to continue
                </p>
              </motion.div>
            </CardHeader>

            <CardContent className="space-y-6 p-6 pt-0 sm:p-8 sm:pt-0">
              <form onSubmit={handleLogin} noValidate className="space-y-6">
                {/* Email Field */}
                <motion.div variants={itemVariants} className="space-y-2">
                  <Label htmlFor="email" className="text-lg font-medium text-red-900">
                    Email
                  </Label>
                  <div
                    className={`flex items-center gap-3 rounded-lg border bg-white px-4 py-2 transition-colors focus-within:ring-2 ${
                      errors.email
                        ? "border-red-500 focus-within:border-red-500 focus-within:ring-red-500/15"
                        : "border-gray-200 focus-within:border-red-900/50 focus-within:ring-red-900/10"
                    }`}
                  >
                    <Mail size={22} className="shrink-0 text-gray-400" aria-hidden="true" />
                    <Input
                      id="email"
                      type="email"
                      autoComplete="email"
                      placeholder="Enter your email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        setErrors((prev) => ({ ...prev, email: "" }));
                        setLoginError("");
                      }}
                      className="h-auto border-0 bg-transparent p-0 text-lg md:text-lg text-gray-900 placeholder:text-gray-400 shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
                      disabled={isLoading}
                      aria-invalid={!!errors.email}
                      aria-describedby={errors.email ? "email-error" : undefined}
                    />
                  </div>
                  <AnimatePresence>
                    {errors.email && (
                      <motion.p
                        id="email-error"
                        role="alert"
                        className="text-sm text-red-600"
                        initial={prefersReducedMotion ? {} : { opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={prefersReducedMotion ? {} : { opacity: 0, y: -4 }}
                        transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
                      >
                        {errors.email}
                      </motion.p>
                    )}
                  </AnimatePresence>
                </motion.div>

                {/* Password Field */}
                <motion.div variants={itemVariants} className="space-y-2">
                  <Label htmlFor="password" className="text-lg font-medium text-red-900">
                    Password
                  </Label>
                  <div
                    className={`flex items-center gap-3 rounded-lg border bg-white px-4 py-2 transition-colors focus-within:ring-2 ${
                      errors.password
                        ? "border-red-500 focus-within:border-red-500 focus-within:ring-red-500/15"
                        : "border-gray-200 focus-within:border-red-900/50 focus-within:ring-red-900/10"
                    }`}
                  >
                    <Lock size={22} className="shrink-0 text-gray-400" aria-hidden="true" />
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        setErrors((prev) => ({ ...prev, password: "" }));
                        setLoginError("");
                      }}
                      className="h-auto border-0 bg-transparent p-0 text-lg md:text-lg text-gray-900 placeholder:text-gray-400 shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
                      disabled={isLoading}
                      aria-invalid={!!errors.password}
                      aria-describedby={errors.password ? "password-error" : undefined}
                    />
                    <motion.button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="shrink-0 text-gray-400 hover:text-red-900 transition-colors disabled:opacity-50"
                      disabled={isLoading}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      whileHover={prefersReducedMotion ? undefined : { scale: 1.12 }}
                      whileTap={prefersReducedMotion ? undefined : { scale: 0.92 }}
                      transition={{ type: "spring", stiffness: 380, damping: 30 }}
                    >
                      <AnimatePresence mode="wait" initial={false}>
                        {showPassword ? (
                          <motion.span
                            key="hide"
                            className="block"
                            initial={prefersReducedMotion ? {} : { opacity: 0, rotate: -15 }}
                            animate={{ opacity: 1, rotate: 0 }}
                            exit={prefersReducedMotion ? {} : { opacity: 0, rotate: 15 }}
                            transition={{ duration: prefersReducedMotion ? 0 : 0.15 }}
                          >
                            <EyeOff size={20} />
                          </motion.span>
                        ) : (
                          <motion.span
                            key="show"
                            className="block"
                            initial={prefersReducedMotion ? {} : { opacity: 0, rotate: 15 }}
                            animate={{ opacity: 1, rotate: 0 }}
                            exit={prefersReducedMotion ? {} : { opacity: 0, rotate: -15 }}
                            transition={{ duration: prefersReducedMotion ? 0 : 0.15 }}
                          >
                            <Eye size={20} />
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </motion.button>
                  </div>
                  <AnimatePresence>
                    {errors.password && (
                      <motion.p
                        id="password-error"
                        role="alert"
                        className="text-sm text-red-600"
                        initial={prefersReducedMotion ? {} : { opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={prefersReducedMotion ? {} : { opacity: 0, y: -4 }}
                        transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
                      >
                        {errors.password}
                      </motion.p>
                    )}
                  </AnimatePresence>
                </motion.div>

                {/* Form / Server Error */}
                <div aria-live="polite" aria-atomic="true">
                  {loginError && (
                    <motion.p
                      role="alert"
                      variants={itemVariants}
                      className="text-sm text-red-600 text-center"
                    >
                      {loginError}
                    </motion.p>
                  )}
                </div>

                {/* Submit Button */}
                <motion.div variants={itemVariants}>
                  <Button
                    type="submit"
                    variant="maroon"
                    size="lg"
                    className="w-full h-12 rounded-lg bg-[#7f1d1d] hover:bg-[#691717] active:bg-[#571212] text-lg font-semibold text-white shadow-sm disabled:opacity-70 disabled:cursor-not-allowed"
                    disabled={isLoading}
                  >
                    {isLoading ? (
                      <span className="flex items-center gap-2">
                        <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        Signing in...
                      </span>
                    ) : (
                      "Sign In"
                    )}
                  </Button>
                </motion.div>

                {/* Register Link */}
                <motion.p variants={itemVariants} className="text-center text-sm text-gray-600">
                  Don't have an account?{" "}
                  <Link
                    to="/register"
                    state={location.state}
                    className="text-red-900 hover:underline font-medium transition-colors"
                  >
                    Create one
                  </Link>
                </motion.p>
              </form>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </main>
  );
}

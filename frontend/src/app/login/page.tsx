"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAppStore } from "@/lib/store";
import { supabase, isSupabaseConfigured } from "@/lib/supabaseClient";
import { Lock, Mail } from "lucide-react";
import { motion } from "framer-motion";
import { useTranslation } from "@/lib/i18n";
import { isServiceOfflineError } from "@/lib/api";
import { LanguageToggle } from "@/components/LanguageToggle";
import { FeedbackAlerts } from "@/components/shared";
import { TurnstileWidget } from "@/components/TurnstileWidget";

import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

export default function Login() {
  const { t } = useTranslation();
  const router = useRouter();
  const { setAuth, theme } = useAppStore();
  const turnstileSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setError(t.login.credentialsRequired);
      return;
    }

    setLoading(true);
    setError(null);

    if (!isSupabaseConfigured) {
      setError(t.login.serviceOffline);
      setLoading(false);
      return;
    }

    if (turnstileSiteKey && !captchaToken) {
      setError("Please complete the security verification check.");
      setLoading(false);
      return;
    }

    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email,
        password,
        ...(captchaToken ? { options: { captchaToken } } : {}),
      });

      if (authError) throw authError;

      if (data?.user && data.session) {
        let role: "admin" | "master" | "db_admin" | "pending" = "pending";
        try {
          const { data: roleData } = await supabase
            .from("user_roles")
            .select("role")
            .eq("user_id", data.user.id)
            .single();
          if (roleData?.role) {
            role = roleData.role as "admin" | "master" | "db_admin" | "pending";
          }
        } catch {
          // role stays "pending" if lookup fails
        }
        if (role === "pending") {
          await supabase.auth.signOut();
          setError("Account does not have an active role. Please contact the DB Admin.");
          setCaptchaToken(null);
          setTurnstileReset((n) => n + 1);
          return;
        }
        setAuth(
          { email: data.user.email || email, id: data.user.id },
          role,
          data.session
        );
        router.push("/");
      }
    } catch (err: any) {
      if (isServiceOfflineError(err) || err?.message?.includes("fetch")) {
        setError(t.login.serviceOffline);
      } else {
        setError(err.message || "Authentication failed. Check your credentials.");
      }
      setCaptchaToken(null);
      setTurnstileReset((n) => n + 1);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-background flex flex-col items-center justify-center p-6 relative font-sans">
      {/* Top Language Switcher */}
      <div className="absolute top-6 right-6">
        <LanguageToggle showLabel />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="max-w-md w-full"
      >
        <Card className="shadow-sm">
          <CardHeader className="text-center pb-6">
            <div className="w-12 h-12 border border-border rounded-xl flex items-center justify-center mx-auto mb-2 bg-muted/30">
              <Lock className="w-5 h-5 text-foreground" />
            </div>
            <CardTitle className="text-xl font-bold tracking-tight">
              {t.login.title}
            </CardTitle>
            <CardDescription className="text-xs">
              {t.login.subtitle}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {/* Form */}
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email" className="text-xs font-semibold">
                  {t.login.emailLabel}
                </Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                  <Input
                    id="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t.login.emailPlaceholder}
                    className="pl-9"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="password" className="text-xs font-semibold">
                  {t.login.passwordLabel}
                </Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                  <Input
                    id="password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t.login.passwordPlaceholder}
                    className="pl-9"
                  />
                </div>
              </div>

              {turnstileSiteKey && (
                <TurnstileWidget
                  siteKey={turnstileSiteKey}
                  theme={theme === "dark" ? "dark" : "light"}
                  resetSignal={turnstileReset}
                  onVerify={setCaptchaToken}
                  onExpire={() => setCaptchaToken(null)}
                  onError={() => setCaptchaToken(null)}
                />
              )}

              <FeedbackAlerts error={error} />

              <Button
                type="submit"
                disabled={loading}
                className="w-full mt-2 font-semibold"
              >
                {loading ? t.login.signingIn : t.login.signInBtn}
              </Button>
            </form>
          </CardContent>
        </Card>
      </motion.div>
    </main>
  );
}

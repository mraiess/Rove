import { useText, PreferencesBar } from "@/components/appearance";
import { Eye, EyeOff } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState, useRef, type FormEvent } from "react";
import { Brand } from "./identity";
import { feedback, post } from "@/lib/client";

export function Access({
  invite,
  local,
  start,
  enter,
}: {
  invite: string;
  start?: "login" | "register";
  local: boolean;
  enter: () => Promise<void>;
}) {
  const tr = useText();

  const [mode, setMode] = useState<string>(invite ? "join" : (start ?? "login"));

  const sending = useRef(false);
  const [visible, reveal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const label =
    mode === "recover"
      ? tr("Reset password")
      : mode === "login"
        ? tr("Sign in")
        : mode === "join"
          ? tr("Join your team")
          : tr("Create agency");
  async function submit(action: string, data?: FormData) {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      await post(action, { ...Object.fromEntries(data ?? []), token: invite });
      await enter();
    } catch (err) {
      const message = feedback(err);
      setError(message);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = new FormData(e.currentTarget);
    if (mode === "recover" && fields.get("confirm") !== fields.get("password")) {
      setError(tr("The passwords do not match."));
      return;
    }
    fields.delete("confirm");
    void submit(mode, fields);
  }
  return (
    <main className="access entrance">
      <PreferencesBar />
      <div className="gate">
        <div className="postcard">
          <div>
            <span className="journey-line" aria-hidden />
            <p>
              {tr("From pickup to return,")} <em>{tr("keep every car in sight.")}</em>
            </p>
          </div>
          <div className="coast">
            <Image src="/route.png" fill sizes="(max-width: 780px) 1px, 560px" alt="" />
          </div>
        </div>
        <section className="access-box">
          <Link className="site-home" aria-label={tr("Rove homepage")} href="/">
            <Brand />
          </Link>
          <h1>{label}</h1>
          <form key={mode} onSubmit={send} className="stack">
            {mode === "recover" && (
              <p>
                {tr(
                  "Use the one-time code you saved in your account. Resetting your password signs out all other devices.",
                )}
              </p>
            )}
            {mode === "register" && (
              <>
                <label>
                  {tr("Agency name")}
                  <input name="company" pattern={".*\\S.*"} required maxLength={80} />
                </label>
                <label>
                  {tr("Agency time zone")}
                  <select name="zone" defaultValue={Intl.DateTimeFormat().resolvedOptions().timeZone}>
                    {["UTC", ...Intl.supportedValuesOf("timeZone")].map((z) => (
                      <option key={z}>{z}</option>
                    ))}
                  </select>
                </label>
              </>
            )}
            {(mode === "join" || mode === "register") && (
              <label>
                {tr("Your name")}
                <input name="name" pattern={".*\\S.*"} autoComplete="name" required maxLength={64} />
              </label>
            )}
            <label>
              {tr("Email")}
              <input type="email" name="email" maxLength={254} required autoComplete="email" />
            </label>
            {mode === "recover" && (
              <label>
                {tr("Recovery code")}
                <input name="code" required maxLength={80} autoComplete="off" spellCheck={false} />
              </label>
            )}
            <div className="secret-field">
              <label>
                {mode === "recover" ? tr("New password") : tr("Password")}
                <input
                  name="password"
                  type={visible ? "text" : "password"}
                  minLength={10}
                  maxLength={128}
                  required
                  placeholder={tr("At least 10 characters")}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                />
              </label>
              <button
                type="button"
                className="reveal-secret"
                aria-label={visible ? tr("Hide password") : tr("Show password")}
                onClick={() => reveal(!visible)}
              >
                {visible ? <EyeOff /> : <Eye />}
              </button>
            </div>
            {mode === "recover" && <ConfirmPassword />}
            {error && (
              <p className="error" role="alert">
                {tr(error)}
              </p>
            )}
            <button className="primary" disabled={busy}>
              {busy ? tr("Please wait…") : label}
            </button>
          </form>
          {start && mode !== "recover" ? (
            <Link className="link auth-switch" href={mode === "login" ? "/inscription" : "/login"}>
              {mode === "login" ? tr("Créer mon agence") : tr("J’ai déjà un compte")}
            </Link>
          ) : (
            <button
              className="link"
              disabled={busy}
              onClick={() => {
                setError("");
                reveal(false);
                setMode(mode === "login" ? "register" : "login");
              }}
            >
              {mode === "login" ? tr("Create an agency") : tr("Back to sign in")}
            </button>
          )}
          {mode === "login" && (
            <button
              className="link"
              disabled={busy}
              onClick={() => {
                setError("");
                reveal(false);
                setMode("recover");
              }}
            >
              {tr("Use a recovery code")}
            </button>
          )}
          {local && (
            <button className="outline" disabled={busy} onClick={() => submit("demo")}>
              {tr("Open a new demo")}
            </button>
          )}
        </section>
      </div>
    </main>
  );
}

export function ConfirmPassword() {
  const tr = useText();

  return (
    <label>
      {tr("Confirm new password")}
      <input
        type="password"
        name="confirm"
        required
        autoComplete="new-password"
        minLength={10}
        maxLength={128}
      />
    </label>
  );
}

import { useText, PreferencesBar } from "@/components/appearance";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Check, KeyRound, ShieldCheck, LogOut } from "lucide-react";
import { localTime, type Actor } from "@/lib/types";
import type { ActionProps } from "./operations";
import { Brand } from "./common";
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
    setBusy(true);
    setError("");
    try {
      await post(action, { ...Object.fromEntries(data ?? []), token: invite });
      await enter();
    } catch (err) {
      const message = feedback(err);
      setError(message);
    } finally {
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
    <main className="access">
      <PreferencesBar />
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
                <input name="company" required maxLength={80} />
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
              <input name="name" autoComplete="name" required maxLength={64} />
            </label>
          )}
          <label>
            {tr("Email")}
            <input type="email" name="email" required autoComplete="email" />
          </label>
          {mode === "recover" && (
            <label>
              {tr("Recovery code")}
              <input name="code" required maxLength={80} autoComplete="off" spellCheck={false} />
            </label>
          )}
          <label>
            {mode === "recover" ? tr("New password") : tr("Password")}
            <input
              name="password"
              type="password"
              minLength={10}
              maxLength={128}
              required
              placeholder={tr("At least 10 characters")}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
            />
          </label>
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
    </main>
  );
}

function ConfirmPassword() {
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

const actions = {
  "new-code": {
    title: "Create recovery code",
    detail:
      "Save this code offline to reset a forgotten password. Creating a new code invalidates the previous one.",
    success: "Recovery code saved",
    icon: KeyRound,
  },
  "revoke-code": {
    title: "Revoke recovery code",
    detail: "Your saved code will stop working immediately. You can create another one here.",
    success: "Recovery code revoked",
    icon: KeyRound,
  },
  "change-password": {
    title: "Change password",
    detail: "This signs out your other devices and revokes your saved recovery code.",
    success: "Password changed · Other devices signed out",
    icon: ShieldCheck,
  },
  "sign-out-others": {
    title: "Sign out other devices",
    detail:
      "Keep this session open and end your other sessions. Drafts on those devices will remain in their browsers.",
    success: "Other devices signed out",
    icon: LogOut,
  },
};

export function Security({ actor, commit, busy, done }: ActionProps & { actor: Actor }) {
  const tr = useText();

  const [choice, choose] = useState<keyof typeof actions>();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  if (code)
    return (
      <div className="stack">
        <h3>{tr("Save your recovery code")}</h3>
        <p>
          {tr(
            "Keep it in a safe place away from this device. Anyone with this code and your email can change your password.",
          )}
        </p>
        <code className="recovery-code" aria-label={tr("Recovery code")}>
          {code}
        </code>
        <small>
          {tr("You can use this code once. Rove cannot display it again after you close this window.")}
        </small>
        <button type="button" className="primary" onClick={() => done(actions["new-code"].success)}>
          <Check /> {tr("I saved the code")}
        </button>
      </div>
    );
  if (!choice)
    return (
      <div className="stack">
        <p>
          {actor.recoveryCreated
            ? tr("Recovery code created ") +
              localTime(actor.recoveryCreated, actor.zone)
                .setLocale(tr.locale)
                .toFormat("d LLL yyyy, HH:mm")
            : tr("No recovery code saved. Create one while you know your password.")}
        </p>
        {(Object.keys(actions) as (keyof typeof actions)[]).map((key) => {
          if (key === "revoke-code" && !actor.recoveryCreated) return null;
          const { icon: Icon, title } = actions[key];
          return (
            <button className="outline" key={key} onClick={() => choose(key)}>
              <Icon />
              {key === "new-code" && actor.recoveryCreated ? tr("Replace recovery code") : tr(title)}
            </button>
          );
        })}
      </div>
    );
  const action = actions[choice];
  return (
    <form
      className="stack"
      onSubmit={async (event) => {
        event.preventDefault();
        setError("");
        const fields = new FormData(event.currentTarget);
        if (choice === "change-password" && fields.get("password") !== fields.get("confirm")) {
          setError(tr("The passwords do not match."));
          return;
        }
        fields.delete("confirm");
        const result = await commit("account", { operation: choice, ...Object.fromEntries(fields) });
        if (result?.code) setCode(result.code);
        else if (result) done(tr(action.success));
      }}
    >
      <p>{tr(action.detail)}</p>
      <label>
        {tr("Current password")}
        <input
          name="current"
          type="password"
          required
          autoComplete="current-password"
          minLength={10}
          maxLength={128}
        />
      </label>
      {choice === "change-password" && (
        <>
          <label>
            {tr("New password")}
            <input
              name="password"
              type="password"
              placeholder={tr("At least 10 characters")}
              required
              autoComplete="new-password"
              minLength={10}
              maxLength={128}
            />
          </label>
          <ConfirmPassword />
        </>
      )}
      {error && (
        <p role="alert" className="error">
          {tr(error)}
        </p>
      )}
      <button className="primary" disabled={busy}>
        {choice === "new-code" && actor.recoveryCreated ? tr("Replace recovery code") : tr(action.title)}
      </button>
    </form>
  );
}

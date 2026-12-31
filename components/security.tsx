import { useText } from "./appearance";
import { ConfirmPassword } from "./access";
import { useState } from "react";
import { Check, KeyRound, ShieldCheck, LogOut } from "lucide-react";
import { localTime, type Actor } from "@/lib/types";
import type { ActionProps } from "./operations";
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
          {tr(
            "You can use this code once. Rove cannot display it again after you close this window.",
          )}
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
        {choice === "new-code" && actor.recoveryCreated
          ? tr("Replace recovery code")
          : tr(action.title)}
      </button>
    </form>
  );
}

"use client";

import { signIn } from "next-auth/react";

const GMAIL_SIGN_IN = {
  prompt: "consent",
  access_type: "offline",
  scope: "openid email profile https://www.googleapis.com/auth/gmail.readonly",
};

type Props = {
  label: string;
  className?: string;
};

export function SignInButton({ label, className = "btn btn-primary" }: Props) {
  return (
    <button
      type="button"
      className={className}
      onClick={() => signIn("google", { callbackUrl: "/app" }, GMAIL_SIGN_IN)}
    >
      {label}
    </button>
  );
}

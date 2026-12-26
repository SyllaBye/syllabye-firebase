import { GoogleAuthProvider, signInWithPopup } from "firebase/auth";

import { auth } from "./firebase";

/**
 * Launches the Firebase Google OAuth popup sign-in flow and resolves with the
 * signed-in credential (triggering AuthContext's auth-state listener).
 *
 * Instantiates a fresh GoogleAuthProvider on every call instead of mutating a
 * shared singleton so an earlier `login_hint` never leaks into later sign-ins.
 * Uses `login_hint` when an email is known (allowing Google to skip the chooser),
 * and falls back to `prompt: "select_account"` otherwise.
 *
 * @param {string} [loginHint] - Email address pre-selected for Google's account chooser.
 * @returns {Promise<import("firebase/auth").UserCredential>} Resolves when OAuth completes.
 */
export function signInWithGoogle(loginHint) {
    // Use a fresh provider per attempt so custom OAuth parameters stay scoped to this click.
    const googleProvider = new GoogleAuthProvider();
    const normalizedHint = loginHint?.trim().toLowerCase();

    // Hint Google toward the faculty email when available; otherwise force the account picker.
    if (normalizedHint) {
        googleProvider.setCustomParameters({ login_hint: normalizedHint });
    } else {
        googleProvider.setCustomParameters({ prompt: "select_account" });
    }

    return signInWithPopup(auth, googleProvider);
}

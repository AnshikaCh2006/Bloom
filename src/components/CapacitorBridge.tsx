"use client";

import { useEffect, useRef } from "react";
import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import { Browser } from "@capacitor/browser";
import { StatusBar, Style } from "@capacitor/status-bar";

const NATIVE_CALLBACK_PREFIX = "com.bloom.app://auth/callback";

/**
 * Native-only Capacitor bridge mounted at the root of Bloom.
 * No-op on standard desktop and mobile web browsers.
 *
 * Responsibilities on Android:
 * 1. Handles both warm-start (`appUrlOpen`) and cold-start (`getLaunchUrl`)
 *    deep-link OAuth callbacks (`com.bloom.app://auth/callback?...`).
 * 2. Never accepts implicit-flow tokens (`access_token`/`refresh_token`) in URLs.
 * 3. Closes the external system browser and navigates the WebView to
 *    `/auth/callback` on the same HTTPS origin so the original PKCE
 *    `code-verifier` cookie is sent and exchanged server-side.
 * 4. Handles the Android hardware back button.
 */
export function CapacitorBridge() {
  const handledUrlRef = useRef<string | null>(null);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) {
      return;
    }

    let urlListenerHandle: { remove: () => Promise<void> } | null = null;
    let backListenerHandle: { remove: () => Promise<void> } | null = null;

    const handleDeepLink = async (incomingUrl: string | undefined | null) => {
      if (!incomingUrl || !incomingUrl.startsWith(NATIVE_CALLBACK_PREFIX)) {
        return;
      }

      // Guard against duplicate delivery from getLaunchUrl + appUrlOpen
      if (handledUrlRef.current === incomingUrl) {
        return;
      }
      handledUrlRef.current = incomingUrl;

      try {
        await Browser.close();
      } catch {
        // External browser may already be dismissed
      }

      try {
        const parsed = new URL(incomingUrl);

        // Security: never allow access_token or refresh_token in deep-link URLs
        const hasForbiddenTokens =
          parsed.searchParams.has("access_token") ||
          parsed.searchParams.has("refresh_token") ||
          parsed.hash.includes("access_token") ||
          parsed.hash.includes("refresh_token");

        if (hasForbiddenTokens) {
          window.location.assign("/login?error=oauth_failed");
          return;
        }

        // Handle cancelled login or provider error parameters cleanly
        const oauthError = parsed.searchParams.get("error");
        if (oauthError) {
          const errorParams = new URLSearchParams();
          errorParams.set("error", oauthError);
          const errorCode = parsed.searchParams.get("error_code");
          const errorDescription = parsed.searchParams.get("error_description");
          if (errorCode) errorParams.set("error_code", errorCode);
          if (errorDescription) {
            errorParams.set("error_description", errorDescription.slice(0, 220));
          }
          window.location.assign(`/login?${errorParams.toString()}`);
          return;
        }

        // Forward ONLY the one-time PKCE authorization code to the same-origin
        // `/auth/callback` route so the original `code-verifier` cookie is sent.
        const code = parsed.searchParams.get("code");
        if (!code) {
          window.location.assign("/login?error=missing_code");
          return;
        }

        const callbackParams = new URLSearchParams();
        callbackParams.set("code", code);
        const next = parsed.searchParams.get("next");
        if (next && next.startsWith("/") && !next.startsWith("//")) {
          callbackParams.set("next", next);
        }

        window.location.assign(`/auth/callback?${callbackParams.toString()}`);
      } catch {
        window.location.assign("/login?error=oauth_failed");
      }
    };

    const setupListeners = async () => {
      // Configure white status bar with dark icons on native platforms
      try {
        await StatusBar.setStyle({ style: Style.Light });
        await StatusBar.setBackgroundColor({ color: "#FFFFFF" });
      } catch {
        // Ignored on platforms where StatusBar styling is controlled by the OS theme
      }

      // 1. Cold-start launch URL check
      try {
        const launch = await App.getLaunchUrl();
        if (launch?.url) {
          await handleDeepLink(launch.url);
        }
      } catch {
        // Ignore if launch URL is unavailable
      }

      // 2. Warm-start deep-link listener
      urlListenerHandle = await App.addListener("appUrlOpen", (event) => {
        void handleDeepLink(event.url);
      });

      // 3. Android hardware back button handling
      //    Give open modals / fullscreen file previews first chance to close.
      backListenerHandle = await App.addListener(
        "backButton",
        ({ canGoBack }) => {
          const backEvent = new CustomEvent("bloom:native-back", {
            cancelable: true,
          });
          window.dispatchEvent(backEvent);
          if (backEvent.defaultPrevented) {
            return;
          }

          const path = window.location.pathname;
          if (canGoBack && path !== "/" && path !== "/login") {
            window.history.back();
          } else {
            void App.minimizeApp();
          }
        }
      );
    };

    void setupListeners();

    return () => {
      if (urlListenerHandle) void urlListenerHandle.remove();
      if (backListenerHandle) void backListenerHandle.remove();
    };
  }, []);

  return null;
}

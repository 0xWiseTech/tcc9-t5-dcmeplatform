
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import WalletConnect from "@/components/WalletConnect";

const navigation = [
  { label: "Overview", href: "/", icon: "⌂" },
  { label: "Explore campaigns", href: "/explore", icon: "◎" },
  { label: "Create campaign", href: "/create-campaign", icon: "+" },
  { label: "My contributions", href: "/my-contributions", icon: "↗" },
  { label: "My campaigns", href: "/my-campaigns", icon: "▤" },
];

export default function AppShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem("fundbridge-theme");
    const initial = saved === "dark" ? "dark" : "light";

    setTheme(initial);
    document.documentElement.dataset.theme = initial;
  }, []);

useEffect(() => {
  function handleThemeChange(event: Event) {
    const nextTheme = (
      event as CustomEvent<"light" | "dark">
    ).detail;

    setTheme(nextTheme);
    document.documentElement.dataset.theme = nextTheme;
    localStorage.setItem("fundbridge-theme", nextTheme);
  }

  window.addEventListener("fundbridge-theme-change", handleThemeChange);

  return () => {
    window.removeEventListener(
      "fundbridge-theme-change",
      handleThemeChange
    );
  };
}, []);
  function toggleTheme() {
    const next = theme === "light" ? "dark" : "light";

    setTheme(next);
    document.documentElement.dataset.theme = next;
    localStorage.setItem("fundbridge-theme", next);
  }

  const currentPage =
    navigation.find((item) => item.href === pathname)?.label ??
    "Campaign details";

  return (
    <div className="fb-app">
      <aside className={`fb-sidebar ${menuOpen ? "fb-sidebar-open" : ""}`}>

        {/* FundBridge brand */}
        <Link
          href="/"
          className="fb-brand"
          onClick={() => setMenuOpen(false)}
        >
          <span className="fb-brand-mark">
            <svg viewBox="0 0 40 40" fill="none" aria-hidden="true">
              <path
                d="M7 31V17L20 7L33 17V31H24V22H16V31H7Z"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
              <path
                d="M4 34H36"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </svg>
          </span>

          <span>
            Fund<span>Bridge</span>
          </span>
        </Link>

        <div className="fb-side-label">WORKSPACE</div>

        {/* Main navigation */}
        <nav className="fb-nav">
          {navigation.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname === item.href;

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className={`fb-nav-link ${active ? "active" : ""}`}
              >
                <span className="fb-nav-icon">{item.icon}</span>
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Settings */}
        <Link
          href="/settings"
          className={`fb-nav-link fb-settings-link ${
            pathname === "/settings" ? "active" : ""
          }`}
        >
          <span className="fb-nav-icon">⚙</span>
          Settings
        </Link>

        {/* Sidebar bottom */}
        <div className="fb-sidebar-bottom">
          <div className="fb-network">
            <span className="fb-network-dot" />
            Sepolia test network
          </div>

          <p>Transparent funding. Real accountability.</p>

          {/* Theme switch */}
          <button
            className="fb-theme-toggle"
            onClick={toggleTheme}
            aria-label={`Switch to ${
              theme === "light" ? "dark" : "light"
            } mode`}
          >
            <span className="fb-theme-icon">
              {theme === "light" ? "☾" : "☀"}
            </span>

            <span>
              {theme === "light"
                ? "Switch to dark mode"
                : "Switch to light mode"}
            </span>

            <span className={`fb-switch ${theme === "dark" ? "on" : ""}`}>
              <span />
            </span>
          </button>

          <span className="fb-sidebar-version">
            FundBridge · Beta
          </span>
        </div>
      </aside>

      {menuOpen && (
        <button
          className="fb-mobile-overlay"
          aria-label="Close navigation"
          onClick={() => setMenuOpen(false)}
        />
      )}

      <div className="fb-main">
        <header className="fb-topbar">
          <button
            className="fb-menu-toggle"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label="Toggle navigation"
          >
            ☰
          </button>

          <div className="fb-breadcrumb">
            <span>FundBridge</span>
            <span className="fb-breadcrumb-divider">/</span>
            <strong>{currentPage}</strong>
          </div>

          <div className="fb-topbar-actions">
            <WalletConnect />
          </div>
        </header>

        <main className="fb-content">
          {children}
        </main>

        <footer className="fb-footer">
          <span>© {new Date().getFullYear()} FundBridge</span>
          <span>Powered by transparent blockchain technology</span>
        </footer>
      </div>
    </div>
  );
}

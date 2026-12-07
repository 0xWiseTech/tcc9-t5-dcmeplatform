
import AppShell from "@/components/AppShell";

export default function SettingsPage() {
  return (
    <AppShell>
      <section className="fb-page-heading">
        <span className="fb-eyebrow">PREFERENCES</span>
        <h1>Settings</h1>
        <p>
          Manage your FundBridge preferences and account settings.
        </p>
      </section>

      <section className="fb-data-panel">
        <h2>Appearance</h2>
        <p>
          Change your theme using the sidebar appearance control.
        </p>

        <h2>Network</h2>
        <p>Sepolia test network</p>
      </section>
    </AppShell>
  );
}

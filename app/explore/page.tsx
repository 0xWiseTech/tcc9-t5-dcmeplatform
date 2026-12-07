
import AppShell from "@/components/AppShell";
import CampaignOverview from "@/components/CampaignOverview";

export default function ExplorePage() {
  return (
    <AppShell>
      <section className="fb-page-heading">
        <span className="fb-eyebrow">DISCOVER PROJECTS</span>
        <h1>Explore campaigns</h1>
        <p>
          Discover projects, review their funding goals,
          and see how their milestones are structured.
        </p>
      </section>

      <CampaignOverview />
    </AppShell>
  );
}

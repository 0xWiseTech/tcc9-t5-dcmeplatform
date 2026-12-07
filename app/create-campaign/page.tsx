
import AppShell from "@/components/AppShell";
import CreateCampaign from "@/components/CreateCampaign";

export default function CreateCampaignPage() {
  return (
    <AppShell>
      <section className="fb-page-heading">
        <span className="fb-eyebrow">
          START SOMETHING MEANINGFUL
        </span>

        <h1>Create a campaign</h1>

        <p>
          Tell people about your project, set your funding goal,
          and define how funds will be released through milestones.
        </p>
      </section>

      <CreateCampaign />
    </AppShell>
  );
}

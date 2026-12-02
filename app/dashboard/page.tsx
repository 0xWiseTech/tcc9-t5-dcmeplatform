import Navbar from "@/components/Navbar";
import CampaignOverview from "@/components/CampaignOverview";

export default function DashboardPage() {
  return (
    <>
      <Navbar />

      <main className="min-h-screen bg-slate-50 px-5 py-10">
        <div className="mx-auto max-w-6xl">
          <header>
            <p className="text-sm font-semibold uppercase tracking-widest text-blue-600">
              TCC9 Capstone
            </p>
            <h1 className="mt-2 text-3xl font-bold text-slate-900">
              Campaign Dashboard
            </h1>
            <p className="mt-2 text-slate-500">
              Monitor crowdfunding campaigns and project milestones.
            </p>
          </header>

          <CampaignOverview />
        </div>
      </main>
    </>
  );
}

import Navbar from "@/components/Navbar";
import WalletConnect from "@/components/WalletConnect";
import CampaignOverview from "@/components/CampaignOverview";

export default function Home() {
  return (
    <>
      <Navbar />

      <main className="min-h-screen bg-slate-50 px-5 py-10">
        <div className="mx-auto max-w-6xl">
          <div className="flex flex-wrap items-center justify-between gap-6 rounded-2xl border border-slate-200 bg-white p-6">
            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-blue-600">
                TCC9 Capstone
              </p>
              <h1 className="mt-2 text-3xl font-bold text-slate-900">
                Milestone Crowdfunding
              </h1>
              <p className="mt-2 text-slate-500">
                Transparent crowdfunding powered by Ethereum.
              </p>
            </div>

            <WalletConnect />
          </div>

          <CampaignOverview />
        </div>
      </main>
    </>
  );
}

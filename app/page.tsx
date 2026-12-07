
import Image from "next/image";
import Link from "next/link";
import AppShell from "@/components/AppShell";

const processSteps = [
  {
    number: "01",
    title: "An idea takes shape",
    description:
      "Creators present a project, explain what it needs, and set a clear funding goal.",
  },
  {
    number: "02",
    title: "People get behind it",
    description:
      "Contributors discover projects and choose the ideas they want to support.",
  },
  {
    number: "03",
    title: "Progress has a structure",
    description:
      "Funding is organized into milestones, giving each project a defined path forward.",
  },
  {
    number: "04",
    title: "Every step can be followed",
    description:
      "Campaign activity is recorded on the blockchain, making progress easier to verify.",
  },
];

export default function Home() {
  return (
    <AppShell>
      <div className="fb-landing">

        {/* HERO */}
        <section className="fb-landing-hero">
          <div className="fb-hero-copy">
            <span className="fb-eyebrow">
              A MORE ACCOUNTABLE WAY TO CROWDFUND
            </span>

            <h1>
              Good ideas deserve
              <span> a clear path forward.</span>
            </h1>

            <p>
              FundBridge brings project creators and contributors together
              through transparent, milestone-based crowdfunding.
            </p>

            <div className="fb-hero-actions">
              <Link href="/explore" className="fb-button fb-button-primary">
                Explore campaigns <span>→</span>
              </Link>

              <Link
                href="/create-campaign"
                className="fb-button fb-button-secondary"
              >
                Start a campaign
              </Link>
            </div>

            <div className="fb-hero-note">
              <span className="fb-network-dot" />
              Built on Ethereum · Currently running on Sepolia testnet
            </div>
          </div>

          <div className="fb-home-photo fb-home-hero-photo">
            <Image
              src="/images/01-hero-community.png"
              alt="Community members working together on a shared project"
              fill
              priority
              sizes="(max-width: 900px) 100vw, 50vw"
            />
            <div className="fb-photo-caption">
              <span>IDEAS BEGIN WITH PEOPLE</span>
              <strong>Shared effort can create lasting impact.</strong>
            </div>
          </div>
        </section>

        {/* INTRODUCTION AND PROJECT JOURNEY */}
        <section className="fb-story-section fb-story-with-image">
          <div className="fb-story-heading">
            <span className="fb-eyebrow">BEYOND THE FUNDING GOAL</span>
            <h2>
              Raising funds is one step.
              <span> Making progress is the point.</span>
            </h2>
          </div>

          <div className="fb-story-body">
            <p>
              A promising idea needs more than attention. It needs people
              willing to support it, a plan that makes sense, and a way to
              follow what happens after the funding begins.
            </p>

            <p>
              FundBridge gives crowdfunding a more structured approach.
              Projects are built around defined goals and milestones, so
              support is connected to a clear plan of action.
            </p>
          </div>

          <div className="fb-journey-feature">
            <div className="fb-journey-image fb-home-photo">
              <Image
                src="/images/02-project-journey.png"
                alt="A completed community center representing the outcome of a funded project"
                fill
                sizes="(max-width: 900px) 100vw, 55vw"
              />
            </div>

            <div className="fb-journey-copy">
              <span className="fb-eyebrow">FROM PLANS TO REAL PROGRESS</span>
              <h3>Funding should lead somewhere meaningful.</h3>
              <p>
                A campaign represents more than a funding target. It represents
                something people are working together to bring into existence.
                Milestones help connect the support received to the work being
                carried out.
              </p>
            </div>
          </div>
        </section>

        {/* HOW IT WORKS */}
        <section className="fb-process-section">
          <div className="fb-section-heading">
            <div>
              <span className="fb-eyebrow">FROM IDEA TO EXECUTION</span>
              <h2>Every project needs a way forward.</h2>
            </div>

            <p>
              A straightforward process that connects the people building
              projects with the people supporting them.
            </p>
          </div>

          <div className="fb-process-grid">
            {processSteps.map((step) => (
              <article className="fb-process-card" key={step.number}>
                <span className="fb-process-number">{step.number}</span>
                <div className="fb-process-line" />
                <h3>{step.title}</h3>
                <p>{step.description}</p>
              </article>
            ))}
          </div>
        </section>

        {/* SMART CONTRACT TRANSPARENCY */}
        <section className="fb-contract-section fb-contract-image-layout">
          <div className="fb-contract-intro">
            <span className="fb-eyebrow">
              HOW YOUR CONTRIBUTION IS PROTECTED
            </span>

            <h2>
              Funding with
              <span> accountability built in.</span>
            </h2>

            <p>
              Contributions are held by the Ethereum smart contract rather
              than released immediately to a campaign creator. Funds become
              available in stages, as project milestones are reviewed and
              approved.
            </p>

            <div className="fb-contract-shield">
              <div className="fb-contract-shield-icon">◇</div>
              <div>
                <strong>Funds are held by the smart contract</strong>
                <p>
                  Campaign funds are governed by the contract's rules,
                  not by a platform administrator.
                </p>
              </div>
            </div>
          </div>

          {/* SMART CONTRACT INFOGRAPHIC */}
          <div className="fb-contract-visual">
            <Image
              src="/images/03-smart-contract.png"
              alt="FundBridge smart contract infographic showing contributions, secured funds, milestone review and voting, approved releases, and eligible refunds"
              width={1672}
              height={941}
              sizes="(max-width: 900px) 100vw, 55vw"
            />
          </div>

          {/* ADDITIONAL CONTRACT EXPLANATION */}
          <div className="fb-contract-explanation">
            <article>
              <span className="fb-contract-detail-number">01</span>
              <div>
                <strong>Milestones require contributor approval</strong>
                <p>
                  After submitting evidence of completed work, the creator
                  opens a seven-day voting period. At least 50% of the
                  campaign's raised funds must be represented in votes,
                  and more than half of the votes cast must approve.
                </p>
              </div>
            </article>

            <article>
              <span className="fb-contract-detail-number">02</span>
              <div>
                <strong>Unreleased funds remain eligible for refunds</strong>
                <p>
                  If a campaign fails, contributors can claim their
                  proportional share of the funds that have not already
                  been released.
                </p>
              </div>
            </article>
          </div>
        </section>

        {/* CREATORS AND CONTRIBUTORS */}
        <section className="fb-audience-section">
          <div className="fb-audience-intro">
            <div>
              <span className="fb-eyebrow">TWO SIDES OF EVERY IDEA</span>
              <h2>Built for the people who make things happen.</h2>
              <p>
                Great projects need people with ideas and people willing
                to support them. FundBridge brings both sides together.
              </p>
            </div>

            <div className="fb-audience-photo fb-home-photo">
              <Image
                src="/images/04-creators-contributors.png"
                alt="Young people collaborating around a laptop"
                fill
                sizes="(max-width: 900px) 100vw, 45vw"
              />
            </div>
          </div>

          <div className="fb-audience-grid">
            <article className="fb-audience-card fb-creator-card">
              <span className="fb-audience-kicker">FOR CREATORS</span>
              <h3>Give your idea the structure to move forward.</h3>
              <p>
                Present your project, set its funding goal, define milestones,
                and bring supporters into the journey.
              </p>
              <Link href="/create-campaign" className="fb-audience-link">
                Create a campaign <span>→</span>
              </Link>
              <div className="fb-audience-decoration">01</div>
            </article>

            <article className="fb-audience-card fb-contributor-card">
              <span className="fb-audience-kicker">FOR CONTRIBUTORS</span>
              <h3>Support projects with a clearer view of their progress.</h3>
              <p>
                Discover campaigns, review their plans, and follow your
                contributions through your connected wallet.
              </p>
              <Link href="/explore" className="fb-audience-link">
                Find a project <span>→</span>
              </Link>
              <div className="fb-audience-decoration">02</div>
            </article>
          </div>
        </section>

        {/* CLOSING CTA */}
        <section className="fb-closing-section">
          <span className="fb-eyebrow">THE NEXT STEP STARTS HERE</span>
          <h2>
            Every meaningful project
            <span> starts somewhere.</span>
          </h2>
          <p>
            Find an idea worth supporting, or bring your own project to the
            people who can help move it forward.
          </p>

          <div className="fb-hero-actions">
            <Link href="/explore" className="fb-button fb-button-primary">
              Explore campaigns <span>→</span>
            </Link>

            <Link
              href="/create-campaign"
              className="fb-button fb-button-secondary"
            >
              Start a campaign
            </Link>
          </div>
        </section>

      </div>
    </AppShell>
  );
}

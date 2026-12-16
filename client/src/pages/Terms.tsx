import SEOHead from "@/components/SEOHead";
import Navbar from "@/components/Navbar";

export default function Terms() {
  return (
    <div className="min-h-screen bg-background">
      <SEOHead
        title="Terms of Service"
        description="BabySitter Connect terms of service — the rules and guidelines for using our platform."
        path="/terms"
        noindex
      />
      <Navbar />
      <div className="container max-w-3xl py-16 md:py-24">
        <h1 className="text-4xl font-bold text-foreground mb-2">
          Terms of Service
        </h1>
        <p className="text-sm text-muted-foreground mb-10">
          Last updated:{" "}
          {new Date().toLocaleDateString("en-US", {
            year: "numeric",
            month: "long",
            day: "numeric",
          })}
        </p>
        <div className="space-y-6 text-muted-foreground leading-relaxed">
          <Section title="Acceptance of Terms">
            By using BabySitter Connect, you agree to these Terms of Service. If
            you do not agree, do not use the platform. We may update these
            terms; continued use constitutes acceptance of changes.
          </Section>
          <Section title="User Accounts">
            You are responsible for maintaining the confidentiality of your
            account credentials. You must be at least 18 years old to create an
            account. You agree to provide accurate and complete information.
          </Section>
          <Section title="For Parents">
            Parents may browse profiles and book babysitters through the
            platform. All bookings are subject to the babysitter's availability
            and confirmation. Payments are processed securely through our
            platform.
          </Section>
          <Section title="For Babysitters">
            Babysitters must complete verification before offering services. You
            represent that all information provided is accurate and that you
            have the necessary qualifications and legal right to provide
            childcare services.
          </Section>
          <Section title="Payments & Fees">
            Fees are clearly displayed before booking confirmation. Payments are
            held in escrow and released after the session. Refund and
            cancellation policies are outlined during the booking process.
          </Section>
          <Section title="Prohibited Conduct">
            Users may not misrepresent their identity, qualifications, or
            services. Harassment, fraud, and any illegal activity are strictly
            prohibited and will result in immediate account termination.
          </Section>
          <Section title="Limitation of Liability">
            BabySitter Connect is a marketplace platform and is not directly
            responsible for the conduct of users. We facilitate connections but
            do not guarantee the quality, safety, or legality of services
            provided.
          </Section>
          <Section title="Contact">
            For questions about these terms, contact us at
            legal@babysitterconnect.tech or through our{" "}
            <a href="/support" className="text-primary hover:underline">
              support page
            </a>
            .
          </Section>
        </div>
      </div>
      <footer className="bg-slate-900 text-slate-400 text-center text-sm py-8">
        <p>
          &copy; {new Date().getFullYear()} BabySitter Connect. All rights
          reserved.
        </p>
      </footer>
    </div>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <h2 className="text-xl font-semibold text-foreground mb-3">{title}</h2>
      <p>{children}</p>
    </div>
  );
}

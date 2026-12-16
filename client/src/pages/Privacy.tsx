import SEOHead from "@/components/SEOHead";
import Navbar from "@/components/Navbar";

export default function Privacy() {
  return (
    <div className="min-h-screen bg-background">
      <SEOHead
        title="Privacy Policy"
        description="BabySitter Connect privacy policy — how we collect, use, and protect your personal information."
        path="/privacy"
        noindex
      />
      <Navbar />
      <div className="container max-w-3xl py-16 md:py-24">
        <h1 className="text-4xl font-bold text-foreground mb-2">
          Privacy Policy
        </h1>
        <p className="text-sm text-muted-foreground mb-10">
          Last updated:{" "}
          {new Date().toLocaleDateString("en-US", {
            year: "numeric",
            month: "long",
            day: "numeric",
          })}
        </p>
        <div className="prose prose-slate max-w-none space-y-6 text-muted-foreground leading-relaxed">
          <Section title="Information We Collect">
            We collect information you provide when creating an account,
            including your name, email address, phone number, and profile
            details. We also collect payment information necessary to process
            bookings, which is handled by our secure payment processor.
          </Section>
          <Section title="How We Use Your Information">
            Your information is used to facilitate bookings, verify identities,
            process payments, send service notifications, and improve our
            platform. We never sell your personal data to third parties.
          </Section>
          <Section title="Information Sharing">
            We share only the information necessary to complete a booking (e.g.,
            your name and profile details with your chosen babysitter). Payment
            data is shared with our payment processor. We may disclose
            information if required by law.
          </Section>
          <Section title="Data Security">
            We implement industry-standard encryption and security measures to
            protect your data. All connections use HTTPS. Payment information is
            processed and stored by PCI-compliant partners.
          </Section>
          <Section title="Cookies">
            We use essential cookies for authentication and security. Analytics
            cookies help us improve the platform. You can control cookie
            preferences through your browser settings.
          </Section>
          <Section title="Your Rights">
            You may access, update, or delete your account information at any
            time through your account settings. Contact us at
            support@babysitterconnect.tech for data requests.
          </Section>
          <Section title="Contact">
            For privacy-related inquiries, contact us at
            privacy@babysitterconnect.tech or through our{" "}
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

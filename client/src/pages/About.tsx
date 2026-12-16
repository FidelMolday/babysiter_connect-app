import SEOHead from "@/components/SEOHead";
import Navbar from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { useLocation } from "wouter";
import { Shield, Users, Heart, Award, Search, ArrowRight } from "lucide-react";

const VALUES = [
  {
    icon: Shield,
    title: "Safety First",
    desc: "Every babysitter is background-checked and ID-verified. Your child's safety is our top priority.",
  },
  {
    icon: Heart,
    title: "Trust Built In",
    desc: "Verified reviews, secure payments, and 24/7 support create peace of mind for every booking.",
  },
  {
    icon: Users,
    title: "Community Driven",
    desc: "We're building a community of caring professionals and families who respect and support each other.",
  },
  {
    icon: Award,
    title: "Quality Assured",
    desc: "Only skilled, experienced, and certified babysitters earn a place on our platform.",
  },
];

export default function About() {
  const [, navigate] = useLocation();

  return (
    <div className="min-h-screen bg-background">
      <SEOHead
        title="About Us"
        description="Learn about BabySitter Connect — our mission to make safe, reliable childcare accessible to every family."
        path="/about"
      />
      <Navbar />
      <section className="py-20 md:py-28 bg-gradient-to-b from-blue-50 to-white">
        <div className="container max-w-4xl text-center">
          <h1 className="text-4xl md:text-5xl font-bold text-foreground mb-6">
            Our Mission
          </h1>
          <p className="text-lg md:text-xl text-muted-foreground leading-relaxed max-w-3xl mx-auto">
            BabySitter Connect was founded to make safe, reliable childcare
            accessible to every family. We believe finding a babysitter should
            be simple, transparent, and stress-free.
          </p>
        </div>
      </section>

      <section className="py-20">
        <div className="container max-w-5xl">
          <div className="text-center mb-14">
            <h2 className="text-3xl font-bold text-foreground mb-4">
              What We Stand For
            </h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              Four principles guide everything we build.
            </p>
          </div>
          <div className="grid md:grid-cols-2 gap-6">
            {VALUES.map(v => (
              <div
                key={v.title}
                className="flex gap-4 p-6 bg-white rounded-xl border border-border shadow-sm"
              >
                <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center flex-shrink-0">
                  <v.icon className="w-6 h-6 text-primary" />
                </div>
                <div>
                  <h3 className="font-semibold text-lg text-foreground mb-1">
                    {v.title}
                  </h3>
                  <p className="text-muted-foreground leading-relaxed">
                    {v.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-20 bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-800">
        <div className="container text-center">
          <h2 className="text-3xl font-bold text-white mb-4">
            Ready to Get Started?
          </h2>
          <p className="text-blue-100 text-lg mb-8 max-w-xl mx-auto">
            Join thousands of families who trust us for their childcare needs.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Button
              size="lg"
              className="bg-white text-blue-700 hover:bg-blue-50 font-semibold px-8 py-6 rounded-xl shadow-lg"
              onClick={() => navigate("/search")}
            >
              <Search className="w-5 h-5 mr-2" /> Find a Babysitter
            </Button>
            <Button
              size="lg"
              variant="outline"
              className="border-white/50 text-white hover:bg-white/10 font-semibold px-8 py-6 rounded-xl"
              onClick={() => navigate("/login")}
            >
              <ArrowRight className="w-5 h-5 mr-2" /> Create Free Account
            </Button>
          </div>
        </div>
      </section>

      <footer className="bg-slate-900 text-slate-400 text-center text-sm py-8">
        <p>
          &copy; {new Date().getFullYear()} BabySitter Connect. All rights
          reserved.
        </p>
      </footer>
    </div>
  );
}

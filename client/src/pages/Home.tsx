import { useState, useEffect, useRef, type ReactNode } from "react";
import { motion } from "framer-motion";
import { useAuth } from "@/_core/hooks/useAuth";
import { useRegion } from "@/contexts/RegionContext";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import Navbar from "@/components/Navbar";
import FeaturedBabysitters from "@/components/FeaturedBabysitters";
import SEOHead from "@/components/SEOHead";
import { useCaptcha } from "@/components/Captcha";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel";
import {
  ArrowRight,
  CheckCircle,
  Clock,
  Heart,
  MapPin,
  Search,
  Shield,
  Star,
  Award,
  Baby,
  DollarSign,
  Phone,
  Quote,
  Users,
} from "lucide-react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";

function regionAwareFAQs(region: string) {
  if (region === "KE") {
    return [
      {
        q: "How does the verification process work?",
        a: "Every babysitter must submit a government-issued ID, complete a live selfie check, and pass a background check. Our team reviews all documents before granting verified status.",
      },
      {
        q: "What if I need to cancel a booking?",
        a: "You can cancel bookings up to 24 hours before the start time for a full refund. Cancellations within 24 hours may be subject to a cancellation fee.",
      },
      {
        q: "How are babysitters vetted?",
        a: "All babysitters undergo a comprehensive screening including national background checks, ID verification, and credential review. Only verified babysitters appear on our platform.",
      },
      {
        q: "Is my payment secure?",
        a: "Yes! Payments are held securely until the session is complete. We use industry-standard encryption and never store your full payment details.",
      },
      {
        q: "Can I book for same-day care?",
        a: "Absolutely! Many babysitters accept same-day bookings. Simply search for available babysitters in your area and send a booking request.",
      },
      {
        q: "What rates should I expect?",
        a: "Rates typically range from 200-500 KES per day or 5,000-15,000 KES per month depending on experience, certifications, and services offered. You can filter by rate on our search page.",
      },
    ];
  }
  return [
    {
      q: "How does the verification process work?",
      a: "Every babysitter must submit a government-issued ID, complete a live selfie check, and pass a background check. Our team reviews all documents before granting verified status.",
    },
    {
      q: "What if I need to cancel a booking?",
      a: "You can cancel bookings up to 24 hours before the start time for a full refund. Cancellations within 24 hours may be subject to a cancellation fee.",
    },
    {
      q: "How are babysitters vetted?",
      a: "All babysitters undergo a comprehensive screening including national background checks, ID verification, and credential review. Only verified babysitters appear on our platform.",
    },
    {
      q: "Is my payment secure?",
      a: "Yes! Payments are held securely until the session is complete. We use industry-standard encryption and never store your full payment details.",
    },
    {
      q: "Can I book for same-day care?",
      a: "Absolutely! Many babysitters accept same-day bookings. Simply search for available babysitters in your area and send a booking request.",
    },
    {
      q: "What rates should I expect?",
      a: "Rates typically range from $15-35/hour depending on experience, certifications, and services offered. You can filter by rate on our search page.",
    },
  ];
}

const DEFAULT_STATS = {
  verifiedBabysitters: 0,
  happyFamilies: 0,
  averageRating: "0.0",
  satisfactionRate: "0%",
};

const HOW_IT_WORKS = [
  {
    step: "01",
    icon: Search,
    title: "Search & Filter",
    description:
      "Enter your location and date. Filter by rate, certifications, languages, and more to find your perfect match.",
    color: "from-blue-400 to-blue-600",
    bgColor: "bg-blue-50",
    iconColor: "text-blue-600",
  },
  {
    step: "02",
    icon: Shield,
    title: "Review & Book",
    description:
      "Browse verified profiles with background checks, read reviews from real parents, and send a booking request.",
    color: "from-rose-400 to-rose-600",
    bgColor: "bg-rose-50",
    iconColor: "text-rose-600",
  },
  {
    step: "03",
    icon: Heart,
    title: "Relax & Trust",
    description:
      "Your babysitter confirms within 2 hours. Payment is held securely until the session is complete.",
    color: "from-purple-400 to-purple-600",
    bgColor: "bg-purple-50",
    iconColor: "text-purple-600",
  },
];

const TRUST_FEATURES = [
  {
    icon: Shield,
    title: "Background Checked",
    description:
      "Every babysitter passes a national criminal background check before joining.",
  },
  {
    icon: CheckCircle,
    title: "ID Verified",
    description:
      "Government-issued ID reviewed and verified by our trust & safety team.",
  },
  {
    icon: Award,
    title: "Certified Professionals",
    description:
      "CPR, First Aid, and childcare certifications verified and displayed on profiles.",
  },
  {
    icon: Clock,
    title: "Secure Payments",
    description:
      "Payments held in escrow and only released after your session is complete.",
  },
  {
    icon: Star,
    title: "Genuine Reviews",
    description:
      "All reviews come from real, verified bookings — no fake testimonials.",
  },
  {
    icon: Phone,
    title: "24/7 Support",
    description:
      "Our team is available around the clock to help with any concerns.",
  },
];

const DEFAULT_TESTIMONIALS = [
  {
    quote:
      "Found the most wonderful babysitter for my son within hours. The background check feature gave me total peace of mind.",
    author: "Sarah M.",
    role: "Mother of 2",
    rating: 5,
  },
  {
    quote:
      "As a first-time parent, I was nervous about leaving my baby with someone new. The verified profiles made all the difference.",
    author: "James K.",
    role: "Father of 1",
    rating: 5,
  },
  {
    quote:
      "We've used BabySitter Connect for over a year now. The consistency and reliability is unmatched.",
    author: "Priya R.",
    role: "Mother of 3",
    rating: 5,
  },
];

const FAQS = [
  {
    q: "How does the verification process work?",
    a: "Every babysitter must submit a government-issued ID, complete a live selfie check, and pass a background check. Our team reviews all documents before granting verified status.",
  },
  {
    q: "What if I need to cancel a booking?",
    a: "You can cancel bookings up to 24 hours before the start time for a full refund. Cancellations within 24 hours may be subject to a cancellation fee.",
  },
  {
    q: "How are babysitters vetted?",
    a: "All babysitters undergo a comprehensive screening including national background checks, ID verification, and credential review. Only verified babysitters appear on our platform.",
  },
  {
    q: "Is my payment secure?",
    a: "Yes! Payments are held securely until the session is complete. We use industry-standard encryption and never store your full payment details.",
  },
  {
    q: "Can I book for same-day care?",
    a: "Absolutely! Many babysitters accept same-day bookings. Simply search for available babysitters in your area and send a booking request.",
  },
  {
    q: "What rates should I expect?",
    a: "Rates typically range from $15-35/hour depending on experience, certifications, and services offered. You can filter by rate on our search page.",
  },
];

const sectionVariants = {
  hidden: { opacity: 0, y: 60 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.6, ease: "easeOut" as const },
  },
};

const staggerVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { staggerChildren: 0.1 } },
};

const cardVariants = {
  hidden: { opacity: 0, y: 40 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.5, ease: "easeOut" as const },
  },
};

function useCountUp(target: string | number, isVisible: boolean) {
  const [count, setCount] = useState(0);
  const duration = 2000;

  useEffect(() => {
    if (!isVisible || !target) {
      setCount(0);
      return;
    }

    const numericTarget =
      typeof target === "string"
        ? parseFloat(target.replace(/[,+%/\s]/g, "")) || 0
        : target;

    if (numericTarget === 0) {
      setCount(0);
      return;
    }

    const isDecimal = numericTarget % 1 !== 0;
    const start = performance.now();
    let frameId: number;

    function animate(now: number) {
      const elapsed = now - start;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = eased * numericTarget;
      setCount(isDecimal ? Math.round(current * 10) / 10 : Math.floor(current));
      if (progress < 1) {
        frameId = requestAnimationFrame(animate);
      }
    }

    frameId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frameId);
  }, [target, isVisible]);

  return count;
}

function CountUpStat({
  value,
  label,
  isVisible,
  index,
}: {
  value: string;
  label: string;
  isVisible: boolean;
  index: number;
}) {
  const count = useCountUp(value, isVisible);
  const hasDecimal = value.includes(".");

  return (
    <div
      className="text-center animate-in fade-in slide-in-from-bottom-4 fill-mode-both"
      style={{ animationDelay: `${index * 150}ms` }}
    >
      <div className="text-2xl md:text-3xl font-bold text-primary mb-1 tabular-nums">
        {hasDecimal ? count.toFixed(1) : count}
        {value.includes("+") ? "+" : ""}
        {value.includes("/5") ? "/5" : ""}
        {value.includes("%") ? "%" : ""}
      </div>
      <div className="text-sm text-muted-foreground">{label}</div>
    </div>
  );
}

function SectionBadge({ children }: { children: ReactNode }) {
  return (
    <span className="inline-block mb-4 text-xs font-semibold uppercase tracking-widest text-primary">
      {children}
    </span>
  );
}

export default function Home() {
  const { isAuthenticated, user } = useAuth();
  const { region } = useRegion();
  const [, navigate] = useLocation();
  const statsRef = useRef(null);
  const [statsVisible, setStatsVisible] = useState(false);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(null);
  const { getToken: captchaGetToken } = useCaptcha();

  const [statsData, setStatsData] = useState(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [testimonials, setTestimonials] = useState(DEFAULT_TESTIMONIALS);

  useEffect(() => {
    fetch("/api/trpc/reviews.getPlatformReviews")
      .then(res => res.json())
      .then(data => {
        const items = data?.result?.data?.json ?? data?.result?.data ?? [];
        if (items.length > 0) {
          setTestimonials(
            items.map((item: any) => ({
              quote: item.review.comment || "Great babysitter!",
              author: item.reviewer.name,
              role: "Verified Parent",
              rating: item.review.rating,
            }))
          );
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetch("/api/trpc/publicStats")
      .then(res => res.json())
      .then(data => {
        if (data?.result?.data?.json) {
          setStatsData(data.result.data.json);
        } else if (data?.result?.data) {
          setStatsData(data.result.data);
        }
        setStatsLoading(false);
      })
      .catch(err => {
        console.error("[Home] Failed to fetch stats:", err);
        setStatsLoading(false);
      });
  }, []);

  useEffect(() => {
    const el = statsRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setStatsVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.3 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const handleFindBabysitter = () => navigate("/search");
  const handleBecomeBabysitter = () => {
    if (isAuthenticated) {
      navigate("/onboarding/babysitter");
    } else {
      navigate("/login");
    }
  };

  const rawStats = statsData || DEFAULT_STATS;
  const totalFamilies =
    rawStats.happyFamilies > 0 ? rawStats.happyFamilies : null;
  const allFAQs = regionAwareFAQs(region);
  const subscribeMutation = trpc.newsletter.subscribe.useMutation({
    onSuccess: data => {
      if (data.wasExisting) {
        toast.success("You're already subscribed!");
      } else if (data.wasResubscribed) {
        toast.success("Welcome back! You've been re-subscribed.");
      } else {
        toast.success("Thanks for subscribing! Check your inbox soon.");
      }
    },
    onError: err => {
      toast.error(
        err.message || "Something went wrong. Please try again later."
      );
    },
  });
  const statsItems = [
    {
      value:
        rawStats.verifiedBabysitters > 0
          ? `${rawStats.verifiedBabysitters.toLocaleString()}+`
          : "0",
      label: "Verified Babysitters",
    },
    {
      value:
        rawStats.happyFamilies > 0
          ? `${rawStats.happyFamilies.toLocaleString()}+`
          : "0",
      label: "Happy Families",
    },
    {
      value: rawStats.averageRating ? `${rawStats.averageRating}/5` : "0.0/5",
      label: "Average Rating",
    },
    { value: rawStats.satisfactionRate || "0%", label: "Satisfaction Rate" },
  ];

  return (
    <div className="min-h-screen bg-background">
      <SEOHead />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Organization",
            name: "BabySitter Connect",
            url: "https://babysitterconnect.tech",
            logo: "https://babysitterconnect.tech/og-image.svg",
            description:
              "Find trusted, verified babysitters near you in minutes. Safe, reliable childcare for your family.",
          }),
        }}
      />
      <Navbar />

      {/* ── Hero Section ─────────────────────────────────── */}
      <motion.section
        className="relative overflow-hidden"
        initial="hidden"
        animate="visible"
        variants={sectionVariants}
      >
        <div className="absolute inset-0">
          <img
            src="/images/hero-bg.jpg"
            alt="Happy family with children playing outdoors"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-br from-blue-600/60 via-blue-700/55 to-indigo-900/55" />
        </div>

        <div className="relative container py-20 md:py-28">
          <div className="max-w-3xl mx-auto text-center">
            <div className="animate-in fade-in slide-in-from-bottom-4 fill-mode-both duration-700">
              <Badge className="mb-6 bg-white/20 text-white border-white/30 hover:bg-white/30 text-sm px-4 py-1.5 backdrop-blur-sm">
                <Shield className="w-3.5 h-3.5 mr-1.5" />
                {totalFamilies
                  ? `Trusted by ${totalFamilies.toLocaleString()}+ families`
                  : "Trusted by thousands of families"}
              </Badge>
            </div>

            <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold text-white leading-tight mb-6 animate-in fade-in slide-in-from-bottom-4 fill-mode-both duration-700 delay-150">
              Find a Trusted Babysitter{" "}
              <span className="text-amber-300 relative">
                Near You
                <svg
                  className="absolute -bottom-1 left-0 w-full h-2 text-amber-300/40"
                  viewBox="0 0 100 8"
                  preserveAspectRatio="none"
                >
                  <path
                    d="M0 4 Q25 0 50 4 Q75 8 100 4"
                    stroke="currentColor"
                    strokeWidth="2"
                    fill="none"
                  />
                </svg>
              </span>{" "}
              in Minutes
            </h1>

            <p className="text-lg md:text-xl text-blue-100 mb-10 max-w-2xl mx-auto leading-relaxed animate-in fade-in slide-in-from-bottom-4 fill-mode-both duration-700 delay-300">
              Every babysitter on our platform is background-checked,
              ID-verified, and reviewed by real families. Your child's safety is
              our top priority.
            </p>

            <div className="flex flex-col sm:flex-row gap-4 justify-center mb-12 animate-in fade-in slide-in-from-bottom-4 fill-mode-both duration-700 delay-450">
              <Button
                size="lg"
                className="bg-white text-blue-700 hover:bg-blue-50 font-semibold text-base px-8 py-6 rounded-xl shadow-lg hover:shadow-xl hover:scale-105 active:scale-100 transition-all duration-200"
                onClick={handleFindBabysitter}
              >
                <Search className="w-5 h-5 mr-2" />
                Find a Babysitter
              </Button>
              <Button
                size="lg"
                variant="outline"
                className="border-white/50 text-white hover:bg-white/10 font-semibold text-base px-8 py-6 rounded-xl hover:scale-105 active:scale-100 transition-all duration-200"
                onClick={handleBecomeBabysitter}
              >
                <Baby className="w-5 h-5 mr-2" />
                Become a Babysitter
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </div>

            <p className="text-sm text-blue-200/70 mb-4 animate-in fade-in fill-mode-both duration-700 delay-550">
              Browse profiles, see rates, and read reviews —{" "}
              <span className="text-amber-300 font-medium">
                no account required
              </span>
            </p>

            <div className="flex flex-wrap items-center justify-center gap-4 text-blue-200 text-sm animate-in fade-in fill-mode-both duration-700 delay-600">
              <span className="flex items-center gap-1.5">
                <MapPin className="w-4 h-4" /> {region === "KE" ? "Available in Nairobi, Kisumu, Mombasa" : "Available in 50+ cities"}
              </span>
              <span className="flex items-center gap-1.5">
                <Clock className="w-4 h-4" /> Book same-day
              </span>
              <span className="flex items-center gap-1.5">
                <Shield className="w-4 h-4" /> 100% background checked
              </span>
            </div>
          </div>
        </div>

        {/* Bottom fade */}
        <div className="absolute bottom-0 left-0 right-0 h-16 bg-gradient-to-t from-background to-transparent" />
      </motion.section>

      <div className="h-1 bg-gradient-to-r from-transparent via-primary/10 to-transparent" />

      {/* ── Stats Bar ────────────────────────────────────── */}
      <section ref={statsRef} className="bg-white border-b border-border">
        <div className="container py-8">
          {statsLoading ? (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-6 md:gap-8">
              {[1, 2, 3, 4].map(i => (
                <div key={i} className="text-center animate-pulse">
                  <div className="h-8 w-20 bg-muted rounded mx-auto mb-2" />
                  <div className="h-4 w-28 bg-muted rounded mx-auto" />
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-6 md:gap-8">
              {statsItems.map((stat, i) => (
                <CountUpStat
                  key={stat.label}
                  value={stat.value}
                  label={stat.label}
                  isVisible={statsVisible}
                  index={i}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      <div className="h-1 bg-gradient-to-r from-transparent via-primary/10 to-transparent" />

      {/* ── Featured Babysitters ─────────────────────────── */}
      <motion.section
        className="py-20 bg-slate-50"
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, margin: "-80px" }}
        variants={sectionVariants}
      >
        <div className="container">
          <div className="text-center mb-14">
            <SectionBadge>Top Rated</SectionBadge>
            <h2 className="text-3xl md:text-4xl font-bold text-foreground mb-4">
              Featured Babysitters
            </h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              Meet some of our highest-rated, verified babysitters ready to care
              for your children.
            </p>
          </div>

          <FeaturedBabysitters />
        </div>
      </motion.section>

      <div className="h-1 bg-gradient-to-r from-transparent via-primary/10 to-transparent" />

      {/* ── Trust & Safety ───────────────────────────────── */}
      <motion.section
        className="py-20 bg-gradient-to-b from-slate-50 to-white relative overflow-hidden"
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, margin: "-80px" }}
        variants={sectionVariants}
      >
        <div className="absolute inset-0 opacity-[0.04]">
          <img
            src="/images/trust-safety.jpg"
            alt="Trusted caregiver with child"
            className="w-full h-full object-cover"
          />
        </div>
        <div className="container relative">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div>
              <SectionBadge>Safety First</SectionBadge>
              <h2 className="text-3xl md:text-4xl font-bold text-foreground mb-4">
                Built on Trust & Safety
              </h2>
              <p className="text-lg text-muted-foreground mb-8">
                We've built multiple layers of verification and protection so
                you can trust every babysitter on our platform.
              </p>
              <div className="grid sm:grid-cols-2 gap-4">
                {TRUST_FEATURES.slice(0, 4).map((feature, i) => (
                  <motion.div
                    key={feature.title}
                    className="group flex gap-3 p-4 bg-white rounded-xl border border-border hover:border-primary/30 hover:shadow-lg hover:-translate-y-1 transition-all duration-300"
                    variants={cardVariants}
                  >
                    <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0 group-hover:bg-primary group-hover:scale-110 transition-all duration-300">
                      <feature.icon className="w-4 h-4 text-primary group-hover:text-white transition-colors duration-300" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-foreground mb-1 text-sm group-hover:text-primary transition-colors duration-200">
                        {feature.title}
                      </h3>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        {feature.description}
                      </p>
                    </div>
                  </motion.div>
                ))}
              </div>
              <div className="grid sm:grid-cols-2 gap-4 mt-4">
                {TRUST_FEATURES.slice(4).map((feature, i) => (
                  <motion.div
                    key={feature.title}
                    className="group flex gap-3 p-4 bg-white rounded-xl border border-border hover:border-primary/30 hover:shadow-lg hover:-translate-y-1 transition-all duration-300"
                    variants={cardVariants}
                  >
                    <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0 group-hover:bg-primary group-hover:scale-110 transition-all duration-300">
                      <feature.icon className="w-4 h-4 text-primary group-hover:text-white transition-colors duration-300" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-foreground mb-1 text-sm group-hover:text-primary transition-colors duration-200">
                        {feature.title}
                      </h3>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        {feature.description}
                      </p>
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>
            <div className="hidden lg:block relative">
              <div className="rounded-2xl overflow-hidden shadow-2xl">
                <img
                  src="/images/trust-safety.jpg"
                  alt="Trusted caregiver with child"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="absolute -bottom-4 -left-4 bg-white rounded-xl shadow-lg p-4 flex items-center gap-3">
                <Shield className="w-8 h-8 text-primary" />
                <div>
                  <p className="font-semibold text-sm">100% Verified</p>
                  <p className="text-xs text-muted-foreground">
                    Every profile is checked
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </motion.section>

      <div className="h-1 bg-gradient-to-r from-transparent via-primary/10 to-transparent" />

      {/* ── Testimonials ─────────────────────────────────── */}
      <motion.section
        className="py-20 bg-white overflow-hidden"
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, margin: "-80px" }}
        variants={sectionVariants}
      >
        <div className="container">
          <div className="text-center mb-14">
            <SectionBadge>Real Parents</SectionBadge>
            <h2 className="text-3xl md:text-4xl font-bold text-foreground mb-4">
              Trusted by Families Like Yours
            </h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              Don't just take our word for it. Here's what parents say about
              BabySitter Connect.
            </p>
          </div>

          <div className="max-w-5xl mx-auto">
            <Carousel
              opts={{
                align: "start",
                loop: true,
              }}
              className="w-full"
            >
              <CarouselContent className="-ml-4 md:-ml-6">
                {testimonials.map((t, i) => (
                  <CarouselItem
                    key={i}
                    className="pl-4 md:pl-6 basis-full md:basis-1/2 lg:basis-1/3"
                  >
                    <motion.div
                      className="h-full p-6 bg-slate-50 rounded-xl border border-border/60 shadow-sm hover:shadow-md hover:-translate-y-1 transition-all duration-300 flex flex-col"
                      variants={cardVariants}
                    >
                      <div className="flex gap-1 mb-4">
                        {Array.from({ length: t.rating }).map((_, s) => (
                          <Star
                            key={s}
                            className="w-4 h-4 fill-amber-400 text-amber-400"
                          />
                        ))}
                      </div>
                      <Quote className="w-6 h-6 text-primary/20 mb-2" />
                      <p className="text-muted-foreground text-sm leading-relaxed mb-4 flex-1">
                        "{t.quote}"
                      </p>
                      <div className="flex items-center gap-2 pt-3 border-t border-border">
                        <img
                          src={`https://i.pravatar.cc/64?u=${t.author.replace(/\s/g, "")}`}
                          alt={t.author}
                          className="w-8 h-8 rounded-full object-cover"
                        />
                        <div>
                          <p className="text-sm font-semibold text-foreground">
                            {t.author}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {t.role}
                          </p>
                        </div>
                      </div>
                    </motion.div>
                  </CarouselItem>
                ))}
              </CarouselContent>
              <div className="flex justify-center gap-2 mt-8">
                <CarouselPrevious className="static translate-y-0 size-9 rounded-full border-border" />
                <CarouselNext className="static translate-y-0 size-9 rounded-full border-border" />
              </div>
            </Carousel>
          </div>
        </div>
      </motion.section>

      <div className="h-1 bg-gradient-to-r from-transparent via-primary/10 to-transparent" />

      {/* ── How It Works ─────────────────────────────────── */}
      <motion.section
        className="py-20 bg-background"
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, margin: "-80px" }}
        variants={sectionVariants}
      >
        <div className="container">
          <div className="text-center mb-14">
            <SectionBadge>Simple Process</SectionBadge>
            <h2 className="text-3xl md:text-4xl font-bold text-foreground mb-4">
              How BabySitter Connect Works
            </h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              From search to session in three easy steps. We handle the hard
              part so you can focus on what matters.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            {HOW_IT_WORKS.map((step, i) => (
              <motion.div
                key={step.step}
                className="relative"
                variants={cardVariants}
              >
                {i < HOW_IT_WORKS.length - 1 && (
                  <div className="hidden md:block absolute top-10 left-[calc(50%+2rem)] w-[calc(100%-4rem)] h-0.5 bg-gradient-to-r from-blue-200 via-rose-200 to-purple-200 z-0">
                    <div className="absolute right-0 top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-primary/30 animate-pulse" />
                  </div>
                )}

                {/* Step number badge */}
                <div className="absolute -top-3 -right-3 w-10 h-10 rounded-full bg-gradient-to-br from-primary to-blue-700 text-white flex items-center justify-center text-sm font-bold z-20 shadow-lg">
                  {step.step}
                </div>

                <Card className="relative z-10 border border-border/50 bg-white/80 backdrop-blur-sm shadow-md hover:shadow-xl transition-all duration-300 hover:-translate-y-2 overflow-hidden group">
                  {/* Image */}
                  <div className="h-44 overflow-hidden">
                    <img
                      src={`/images/how-step${i + 1}.jpg`}
                      alt={`Step ${i + 1}: How BabySitter Connect works`}
                      className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700"
                    />
                  </div>

                  {/* Top gradient line */}
                  <div
                    className={`h-1.5 w-full bg-gradient-to-r ${step.color} transform origin-left scale-x-0 group-hover:scale-x-100 transition-transform duration-500`}
                  />

                  <CardContent className="p-6">
                    <div className="flex items-start gap-4 mb-4">
                      <div
                        className={`w-12 h-12 rounded-2xl ${step.bgColor} flex items-center justify-center flex-shrink-0 group-hover:scale-110 group-hover:rotate-3 transition-all duration-300`}
                      >
                        <step.icon className={`w-6 h-6 ${step.iconColor}`} />
                      </div>
                    </div>
                    <h3 className="text-xl font-bold text-foreground mb-2 group-hover:text-primary transition-colors duration-200">
                      {step.title}
                    </h3>
                    <p className="text-muted-foreground leading-relaxed text-sm">
                      {step.description}
                    </p>
                  </CardContent>

                  {/* Bottom-right decorative gradient */}
                  <div
                    className={`absolute -bottom-6 -right-6 w-24 h-24 rounded-full bg-gradient-to-br ${step.color} opacity-0 group-hover:opacity-10 transition-opacity duration-500`}
                  />
                </Card>
              </motion.div>
            ))}
          </div>
        </div>
      </motion.section>

      <div className="h-1 bg-gradient-to-r from-transparent via-primary/10 to-transparent" />

      {/* ── For Babysitters ───────────────────────────────── */}
      <motion.section
        className="py-20 bg-gradient-to-b from-white to-slate-50 relative overflow-hidden"
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, margin: "-80px" }}
        variants={sectionVariants}
      >
        <div className="absolute top-0 right-0 w-72 h-72 bg-primary/[0.03] rounded-full -translate-y-1/2 translate-x-1/3 blur-3xl" />
        <div className="container relative">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div>
              <SectionBadge>For Babysitters</SectionBadge>
              <h2 className="text-3xl md:text-4xl font-bold text-foreground mb-4">
                Turn Your Passion into Profit
              </h2>
              <p className="text-lg text-muted-foreground mb-6">
                Set your own hours, choose the families you work with, and earn
                competitive rates — all while doing what you love.
              </p>
              <ul className="space-y-4 mb-8">
                {[
                  {
                    icon: DollarSign,
                    text: region === "KE" ? "Set daily or monthly rates — keep 85% of every booking" : "Set your own rates — keep 85% of every booking",
                  },
                  {
                    icon: Clock,
                    text: "Flexible schedule: work when, where, and how much you want",
                  },
                  {
                    icon: Shield,
                    text: "Free background check and ID verification included",
                  },
                  {
                    icon: Users,
                    text: "Join a community of 2,000+ professional babysitters",
                  },
                ].map(item => (
                  <li key={item.text} className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0 mt-0.5">
                      <item.icon className="w-4 h-4 text-primary" />
                    </div>
                    <span className="text-muted-foreground">{item.text}</span>
                  </li>
                ))}
              </ul>
              <Button
                size="lg"
                className="font-semibold px-8 py-6 rounded-xl shadow-lg hover:shadow-xl transition-all"
                onClick={handleBecomeBabysitter}
              >
                <Award className="w-5 h-5 mr-2" />
                Start Applying Today
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </div>
            <div className="hidden lg:block relative">
              <div className="rounded-2xl overflow-hidden shadow-2xl">
                <img
                  src="/images/cta-family.jpg"
                  alt="Babysitter with children"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="absolute -bottom-4 -left-4 bg-white rounded-xl shadow-lg p-4 flex items-center gap-3">
                <DollarSign className="w-8 h-8 text-primary" />
                <div>
                  <p className="font-semibold text-sm">{region === "KE" ? "Avg. 400-500 KES/day" : "Avg. $22/hr"}</p>
                  <p className="text-xs text-muted-foreground">
                    {region === "KE" ? "Earn daily or monthly" : "Earn what you're worth"}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </motion.section>

      <div className="h-1 bg-gradient-to-r from-transparent via-primary/10 to-transparent" />

      {/* ── CTA Banner ───────────────────────────────────── */}
      <motion.section
        className="py-20 relative overflow-hidden"
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, margin: "-80px" }}
        variants={sectionVariants}
      >
        <div className="absolute inset-0">
          <img
            src="/images/cta-family.jpg"
            alt="Babysitter playing with children"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-blue-600/92 via-indigo-700/90 to-purple-800/92" />
        </div>
        <div className="absolute top-0 right-0 w-64 h-64 bg-white/5 rounded-full -translate-y-1/2 translate-x-1/2 blur-3xl" />
        <div className="absolute bottom-0 left-0 w-48 h-48 bg-amber-300/10 rounded-full translate-y-1/2 -translate-x-1/2 blur-3xl" />

        <div className="container text-center relative">
          <h2 className="text-3xl md:text-4xl font-bold text-white mb-4">
            Ready to Find Your Perfect Babysitter?
          </h2>
          <p className="text-blue-100 text-lg mb-8 max-w-xl mx-auto">
            Join thousands of families who trust BabySitter Connect for safe,
            reliable childcare.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Button
              size="lg"
              className="bg-white text-blue-700 hover:bg-blue-50 font-semibold text-base px-8 shadow-lg hover:shadow-xl hover:scale-105 active:scale-100 transition-all duration-200"
              onClick={handleFindBabysitter}
            >
              <Search className="w-5 h-5 mr-2" />
              Search Babysitters
            </Button>
            {!isAuthenticated && (
              <Button
                size="lg"
                variant="outline"
                className="border-white/50 text-white hover:bg-white/10 font-semibold text-base px-8 hover:scale-105 active:scale-100 transition-all duration-200"
                onClick={() => navigate("/login")}
              >
                <Users className="w-5 h-5 mr-2" />
                Create Free Account
              </Button>
            )}
          </div>
        </div>
      </motion.section>

      <div className="h-1 bg-gradient-to-r from-transparent via-primary/10 to-transparent" />

      {/* ── FAQ Section ──────────────────────────────────── */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: allFAQs.map(faq => ({
              "@type": "Question",
              name: faq.q,
              acceptedAnswer: {
                "@type": "Answer",
                text: faq.a,
              },
            })),
          }),
        }}
      />
      <motion.section
        className="py-20 bg-white"
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, margin: "-80px" }}
        variants={sectionVariants}
      >
        <div className="container">
          <div className="text-center mb-14">
            <SectionBadge>FAQ</SectionBadge>
            <h2 className="text-3xl md:text-4xl font-bold text-foreground mb-4">
              Frequently Asked Questions
            </h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              Everything you need to know about using BabySitter Connect.
            </p>
          </div>

          <div className="max-w-3xl mx-auto space-y-4">
            {allFAQs.map((faq, i) => (
              <motion.div
                key={i}
                className={`bg-white rounded-xl border transition-all duration-300 cursor-pointer ${openFaqIndex === i ? "border-primary/30 shadow-md" : "border-border hover:border-primary/30 hover:shadow-sm"}`}
                onClick={() => setOpenFaqIndex(openFaqIndex === i ? null : i)}
                variants={cardVariants}
              >
                <div className="flex items-center justify-between gap-4 p-6">
                  <h3 className="font-semibold text-foreground flex-1 min-w-0">
                    {faq.q}
                  </h3>
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 transition-all duration-300 ${openFaqIndex === i ? "bg-primary text-white rotate-180" : "bg-primary/10 text-primary"}`}
                  >
                    <svg
                      className="w-4 h-4 transition-transform duration-300"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M19 9l-7 7-7-7"
                      />
                    </svg>
                  </div>
                </div>
                <div
                  className={`overflow-hidden transition-all duration-300 ease-in-out ${openFaqIndex === i ? "max-h-96 opacity-100" : "max-h-0 opacity-0"}`}
                >
                  <div className="px-6 pb-6 pt-0">
                    <p className="text-muted-foreground leading-relaxed">
                      {faq.a}
                    </p>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>

          <div className="mt-10 text-center">
            <div className="inline-flex flex-col sm:flex-row items-center gap-3 bg-green-50 border border-green-200 rounded-xl px-6 py-4 sm:px-8 sm:py-5">
              <svg
                className="w-8 h-8 text-green-600 flex-shrink-0"
                viewBox="0 0 24 24"
                fill="currentColor"
              >
                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
              </svg>
              <div className="text-left">
                <p className="font-semibold text-green-800 text-sm sm:text-base">
                  Still have questions?
                </p>
                <p className="text-green-600 text-xs sm:text-sm">
                  Chat with us on WhatsApp for quick answers
                </p>
              </div>
              <a
                href={`https://wa.me/${import.meta.env.VITE_WHATSAPP_NUMBER}?text=${encodeURIComponent("Hi, I have a question about BabySitter Connect")}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white text-sm font-medium px-5 py-2.5 rounded-full transition-colors flex-shrink-0"
              >
                <svg
                  className="w-4 h-4"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                >
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
                </svg>
                Chat on WhatsApp
              </a>
            </div>
          </div>
        </div>
      </motion.section>

      <div className="h-1 bg-gradient-to-r from-transparent via-primary/10 to-transparent" />

      {/* ── Email Capture ─────────────────────────────────── */}
      <motion.section
        className="py-20 bg-gradient-to-b from-slate-50 to-white"
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, margin: "-80px" }}
        variants={sectionVariants}
      >
        <div className="container max-w-2xl text-center">
          <SectionBadge>Stay Connected</SectionBadge>
          <h2 className="text-3xl md:text-4xl font-bold text-foreground mb-4">
            Get Childcare Tips & Updates
          </h2>
          <p className="text-lg text-muted-foreground mb-8">
            Join our newsletter for parenting tips, safety guides, and early
            access to new babysitters in your area.
          </p>
          <form
            onSubmit={async e => {
              e.preventDefault();
              const form = e.target as HTMLFormElement;
              const email = new FormData(form).get("email") as string;
              if (!email) return;
              subscribeMutation.mutate({
                email,
                captchaToken: await captchaGetToken("newsletter"),
              });
              form.reset();
            }}
            className="flex flex-col sm:flex-row gap-3 max-w-md mx-auto"
          >
            <input
              type="email"
              name="email"
              placeholder="Enter your email"
              required
              disabled={subscribeMutation.isPending}
              className="flex-1 px-4 py-3 rounded-xl border border-border bg-white text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-all disabled:opacity-50"
            />
            <Button
              type="submit"
              className="px-6 py-3 rounded-xl font-semibold"
              disabled={subscribeMutation.isPending}
            >
              {subscribeMutation.isPending ? "Subscribing..." : "Subscribe"}
            </Button>
          </form>
          <p className="text-xs text-muted-foreground mt-4">
            No spam — unsubscribe anytime. We respect your inbox.
          </p>
        </div>
      </motion.section>

      <div className="h-1 bg-gradient-to-r from-transparent via-primary/10 to-transparent" />

      {/* ── Footer ───────────────────────────────────────── */}
      <footer className="bg-slate-900 text-slate-300 py-12">
        <div className="container">
          <div className="grid sm:grid-cols-2 md:grid-cols-4 gap-8 mb-8">
            <div>
              <div className="flex items-center gap-2 mb-4">
                <img
                  src="/logo-nav.png"
                  alt="BabySitter Connect"
                  className="w-8 h-8 rounded-lg shadow-sm object-cover"
                />
                <span className="font-bold text-white">BabySitterConnect</span>
              </div>
              <p className="text-sm text-slate-400 leading-relaxed mb-4">
                The trusted marketplace connecting families with verified,
                professional babysitters.
              </p>
            </div>
            <div>
              <h4 className="font-semibold text-white mb-3">For Parents</h4>
              <ul className="space-y-2 text-sm">
                <li>
                  <a
                    href="/search"
                    className="hover:text-white transition-colors"
                  >
                    Find a Babysitter
                  </a>
                </li>
                <li>
                  <a
                    href="/search"
                    className="hover:text-white transition-colors"
                  >
                    How It Works
                  </a>
                </li>
                <li>
                  <a
                    href="/support"
                    className="hover:text-white transition-colors"
                  >
                    Safety Center
                  </a>
                </li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold text-white mb-3">For Babysitters</h4>
              <ul className="space-y-2 text-sm">
                <li>
                  <a
                    href="/onboarding"
                    className="hover:text-white transition-colors"
                  >
                    Become a Babysitter
                  </a>
                </li>
                <li>
                  <a
                    href="/onboarding"
                    className="hover:text-white transition-colors"
                  >
                    Earnings Guide
                  </a>
                </li>
                <li>
                  <a
                    href="/support"
                    className="hover:text-white transition-colors"
                  >
                    Verification Process
                  </a>
                </li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold text-white mb-3">Company</h4>
              <ul className="space-y-2 text-sm">
                <li>
                  <a
                    href="/about"
                    className="hover:text-white transition-colors"
                  >
                    About Us
                  </a>
                </li>
                <li>
                  <a
                    href="/privacy"
                    className="hover:text-white transition-colors"
                  >
                    Privacy Policy
                  </a>
                </li>
                <li>
                  <a
                    href="/terms"
                    className="hover:text-white transition-colors"
                  >
                    Terms of Service
                  </a>
                </li>
              </ul>
            </div>
          </div>
          <div className="border-t border-slate-800 pt-6 flex flex-col sm:flex-row justify-between items-center gap-4 text-sm text-slate-500">
            <span>&copy; 2026 BabySitter Connect. All rights reserved.</span>
            <span className="flex items-center gap-1">
              Made with{" "}
              <Heart className="w-3 h-3 text-red-400 fill-red-400 mx-1" /> for
              families everywhere
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}

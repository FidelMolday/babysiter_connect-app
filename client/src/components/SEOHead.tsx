import { Helmet } from "react-helmet-async";

interface SEOHeadProps {
  title?: string;
  description?: string;
  path?: string;
  image?: string;
  noindex?: boolean;
}

const SITE_NAME = "BabySitter Connect";
const DEFAULT_DESCRIPTION =
  "Find trusted, verified babysitters near you in minutes. Safe, reliable childcare for your family.";
const BASE_URL = "https://babysitterconnect.tech";
const DEFAULT_IMAGE = `${BASE_URL}/og-image.svg`;

export default function SEOHead({
  title,
  description,
  path,
  image,
  noindex,
}: SEOHeadProps) {
  const fullTitle = title
    ? `${title} | ${SITE_NAME}`
    : `${SITE_NAME} — Trusted Childcare Marketplace`;
  const fullDescription = description || DEFAULT_DESCRIPTION;
  const url = `${BASE_URL}${path || "/"}`;
  const imageUrl = image || DEFAULT_IMAGE;

  return (
    <Helmet>
      <title>{fullTitle}</title>
      <meta name="description" content={fullDescription} />
      <link rel="canonical" href={url} />
      {noindex && <meta name="robots" content="noindex, nofollow" />}
      <meta property="og:type" content="website" />
      <meta property="og:site_name" content={SITE_NAME} />
      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={fullDescription} />
      <meta property="og:url" content={url} />
      <meta property="og:image" content={imageUrl} />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={fullTitle} />
      <meta name="twitter:description" content={fullDescription} />
      <meta name="twitter:image" content={imageUrl} />
    </Helmet>
  );
}

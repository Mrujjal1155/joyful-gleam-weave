/** Fixed VIP Pass offer cards. Text is intentionally verbatim; admins only map each card to a supplier product. */
export type VipBadge = "new" | "almost" | "unavailable" | null;
export type VipOffer = {
  slot: string;
  section: "insider" | "annual";
  brand: string;
  icon?: string; // simple-icons slug
  color?: string;
  title: string;
  description: string;
  note?: string;
  value?: string;
  badge: VipBadge;
  featured?: boolean;
};

const UNAVAILABLE = "This offer is temporarily unavailable at the partner’s request.";
export const VIP_UNAVAILABLE_TEXT = UNAVAILABLE;

export const VIP_OFFERS: VipOffer[] = [
  { slot: "elevenlabs", section: "insider", brand: "ElevenLabs", icon: "elevenlabs", title: "1 year free of ElevenLabs Creator Plan", description: "The all in one creative platform. Create with 11,000+ voices or clone your own and use our agents to generate video, images, music, and dubbing from 50+ models.", value: "$264 value", badge: null },
  { slot: "gamma", section: "insider", brand: "GAMMA", color: "#1D2A6B", title: "1 year free of Gamma Pro", description: "Create AI-powered presentations, websites, and more in minutes.", value: "$216 value", badge: null },
  { slot: "google-ai-pro", section: "insider", brand: "Google AI Pro", icon: "googlegemini", title: "1 year of Google AI Pro at no cost", description: "Higher access to Gemini, NotebookLM, Antigravity, Nano Banana, Flow, 5 TB of cloud storage, and more.", value: "$240 value", badge: null },
  { slot: "higgsfield", section: "insider", brand: "Higgsfield", title: "1 year free of Higgsfield Pro", description: "All-in-one agentic AI content creation platform for professional creators and marketers.", value: "$348 VALUE", badge: "new" },
  { slot: "lovable", section: "insider", brand: "Lovable", icon: "lovable", title: "1 year free of Lovable Pro", description: "AI-powered app builder. Turn your ideas into apps in seconds, from prototypes to production-ready apps.", value: "$252 value", badge: null, featured: true },
  { slot: "mercury", section: "insider", brand: "MERCURY", title: "2 years free of Mercury Personal", description: "Banking* with the power and precision of great software.", note: "*Mercury is a fintech company, not an FDIC-insured bank. Banking services provided through Choice Financial Group and Column N.A., Members FDIC.", value: "$480 VALUE", badge: "new" },
  { slot: "n8n", section: "insider", brand: "n8n", icon: "n8n", title: "1 year free of n8n Cloud Starter", description: "Workflow engine for AI automation. Visually orchestrate AI, humans, code, and APIs.", value: "$240 value", badge: "almost" },
  { slot: "pangram", section: "insider", brand: "Pangram.", title: "1 year free of Pangram Professional", description: "An AI detector that actually works.", value: "$540 VALUE", badge: "new" },
  { slot: "replit", section: "insider", brand: "replit", icon: "replit", title: "1 year free of Replit Core", description: "From prototype to production-ready app, code securely using natural language with database, auth, and deployment built in.", value: "$240 value", badge: null },
  { slot: "runway", section: "insider", brand: "runway", title: "1 year free of Runway Pro", description: "AI creative platform that gives everyone access to the best models in the world for video, image, audio and beyond.", value: "$336 VALUE", badge: "new" },
  { slot: "stripe-atlas", section: "insider", brand: "Atlas", icon: "stripe", color: "#F26B1D", title: "40% off Stripe Atlas", description: "Incorporate your company in a few clicks. Bank, fundraise, and charge customers immediately after incorporating.", value: "$200 value", badge: null },
  { slot: "supabase", section: "insider", brand: "supabase", icon: "supabase", title: "1 year of Supabase Pro in credits", description: "Easy-to-use, open-source managed database with an all-in-one suite of integrated backend services.", value: "$300 value", badge: null },
  { slot: "x-premium", section: "insider", brand: "The X Subscription", icon: "x", title: "One year free of The X Subscription: Premium", description: "Includes Grok, Grok Build/Cursor, Grok Bot, and X Premium.", value: "$360 value", badge: "new" },

  { slot: "brainfm", section: "annual", brand: "brain.fm", title: "1 year free of Brain.fm", description: "Focus-music app that helps you drop into deep work faster and stay in flow longer.", value: "$100 VALUE", badge: null },
  { slot: "customerio", section: "annual", brand: "customer.io", color: "#1E3A4C", title: "1 year free of Customer.io Essentials", description: "The ultimate customer engagement platform for product-led teams.", value: "$1,200 VALUE", badge: null },
  { slot: "factory", section: "annual", brand: "FACTORY", title: "1 year free of Factory Pro", description: "Software development agent built for production engineering work and automations", badge: "unavailable" },
  { slot: "fin", section: "annual", brand: "Fin", title: "1 year free of Fin AI Agent + Fin Advanced (5 seats and $100/month in AI outcome credits)", description: "AI Agent for customer service.", value: "$7,140 value", badge: null },
  { slot: "framer", section: "annual", brand: "Framer", icon: "framer", title: "1 year free of Framer Pro", description: "Design-first website builder that lets you build, ship, and manage your company's site without help from engineering.", value: "$360 value", badge: null },
  { slot: "granola", section: "annual", brand: "granola", title: "1 year free of Granola Business (10 seats)", description: "The AI notepad for people in back-to-back meetings.", value: "$1,680 value", badge: null },
  { slot: "jam", section: "annual", brand: "Jam", title: "1 year free of Jam Team plan for 10 seats", description: "Turns a bug into a complete report devs and agents can fix.", value: "$1,920 VALUE", badge: null },
  { slot: "linear", section: "annual", brand: "Linear", icon: "linear", title: "1 year free of Linear Business (5 seats)", description: "A purpose-built tool for planning and building products—streamline issues, projects, and product roadmaps.", badge: "unavailable" },
  { slot: "magic-patterns", section: "annual", brand: "Magic Patterns", title: "1 year free of Magic Patterns Starter", description: "AI prototyping tool that helps product teams build interactive designs, get user feedback, and use their existing styles.", value: "$240 value", badge: null },
  { slot: "manus", section: "annual", brand: "Manus", title: "1 year free of Manus with 4,000 credits per month", description: "A general AI agent that gets work done, delivering research, slides, websites, images, videos, charts, and more.", value: "$240 value", badge: null },
  { slot: "mobbin", section: "annual", brand: "Mobbin", title: "1 year free of Mobbin Team (10 seats)", description: "The world’s most comprehensive UI/UX design reference library of mobile and web apps.", value: "$1,920 value", badge: null },
  { slot: "notion", section: "annual", brand: "Notion", icon: "notion", title: "1 year free of Notion Business", description: "Collaborative AI workspace where teams and agents work together.", value: "$240 value", badge: null },
  { slot: "posthog", section: "annual", brand: "PostHog", icon: "posthog", title: "1 year free of PostHog Scale with 2x monthly limits", description: "All-in-one platform with every SaaS you need—from analytics to data warehouse to surveys and more.", value: "$16,500 value", badge: null },
  { slot: "railway", section: "annual", brand: "Railway", icon: "railway", title: "1 year free of Railway Hobby", description: "AI-native cloud platform that hosts production-ready deployments with one-click simplicity.", badge: "unavailable" },
  { slot: "readwise", section: "annual", brand: "Readwise", title: "1 year free Readwise and Reader", description: "Brings all your reading (articles, PDFs, newsletters, youtube, and much more) into one place, then lets you highlight, organize, search, and unpack it with AI.", value: "$120 VALUE", badge: null },
  { slot: "resend", section: "annual", brand: "Resend", icon: "resend", title: "1 year free of Resend Transactional Pro", description: "Email for developers. Reach humans instead of spam filters.", value: "$240 VALUE", badge: null },
  { slot: "supercut", section: "annual", brand: "Supercut", title: "1 year free of Supercut Pro for 10 seats", description: "AI native screen recording designed for clean, fast, and slick communication.", value: "$1,800 VALUE", badge: null },
  { slot: "waking-up", section: "annual", brand: "WAKING UP", title: "1 year free of Waking Up", description: "A new operating system for your mind.", value: "$129 VALUE", badge: null },
  { slot: "warp", section: "annual", brand: "warp", icon: "warp", title: "1 year free of Warp Build", description: "The first agentic development environment featuring the top overall coding agent.", value: "$240 value", badge: null },
  { slot: "wispr-flow", section: "annual", brand: "Flow", title: "1 year free of Wispr Flow Pro", description: "Effortless voice dictation with zero edits on Mac, Windows, and iOS. Unblock your team and share context as fast as you think.", value: "$180 value", badge: null },
];

export const VIP_MARQUEE = ["GAMMA", "MERCURY", "n8n", "Flow", "runway", "Mobbin", "Magic Patterns", "Higgsfield", "ElevenLabs", "Replit", "WARP", "Fin", "Notion", "PostHog", "customer.io", "Supabase"];

export function parseVipMap(raw: string | null | undefined): Record<string, string> {
  try {
    const v = JSON.parse(raw || "{}");
    if (!v || typeof v !== "object") return {};
    const out: Record<string, string> = {};
    for (const [k, id] of Object.entries(v)) if (typeof id === "string" && id.trim()) out[k] = id.trim();
    return out;
  } catch {
    return {};
  }
}

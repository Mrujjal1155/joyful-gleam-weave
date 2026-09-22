import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowRight, CalendarDays, ChevronDown, ChevronUp, Newspaper, Sparkles, Tag } from "lucide-react";
import { StoreShell } from "@/components/StoreShell";
import { productionUrlFor } from "@/lib/site-url";
import { useT } from "@/lib/i18n";

export const Route = createFileRoute("/blog")({
  head: () => ({
    meta: [
      { title: "Blog — AI Tools News & Updates | Lovable Credit" },
      {
        name: "description",
        content:
          "Latest AI tools news, subscription updates, price changes and guides from lovableCredit.com — ChatGPT, Gemini, Claude, Midjourney and more.",
      },
      { property: "og:title", content: "Blog — AI Tools News & Updates | Lovable Credit" },
      {
        property: "og:description",
        content: "AI tools news, updates and buying guides — stay ahead of every release and price change.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { property: "og:url", content: productionUrlFor("/blog") },
    ],
    links: [{ rel: "canonical", href: productionUrlFor("/blog") }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "Blog",
          "@id": `${productionUrlFor("/blog")}#blog`,
          name: "Lovable Credit Blog",
          url: productionUrlFor("/blog"),
          description:
            "AI tools news, subscription updates, price changes and buying guides from Lovable Credit.",
          publisher: { "@id": "https://lovablecredit.com/#organization" },
          blogPost: POSTS.map((p) => ({
            "@type": "BlogPosting",
            headline: p.title,
            description: p.excerpt,
            datePublished: new Date(p.date).toISOString().slice(0, 10),
            articleSection: p.tag,
            url: `${productionUrlFor("/blog")}#${p.id}`,
            author: { "@type": "Organization", name: "Lovable Credit" },
            publisher: { "@id": "https://lovablecredit.com/#organization" },
          })),
        }),
      },
    ],
  }),
  component: BlogPage,
});

type Post = {
  id: string;
  tag: string;
  date: string;
  read: string;
  title: string;
  excerpt: string;
  body: string[];
  featured?: boolean;
};

const POSTS: Post[] = [
  {
    id: "gpt-5-update",
    tag: "AI Tools",
    date: "Sep 18, 2026",
    read: "4 min read",
    title: "ChatGPT-5 subscriptions: what's new and which plan is worth it",
    excerpt:
      "OpenAI's latest flagship brings longer memory, faster reasoning and bigger context. Here's what actually changed and which plan makes sense for you.",
    body: [
      "OpenAI's newest flagship model pushes reasoning, coding and long-document work noticeably further than the previous generation. The biggest practical changes are a much larger context window, persistent memory across chats, and faster responses on the Plus tier.",
      "For most users the Plus plan remains the sweet spot: you get priority access to the flagship model, advanced voice, image tools and higher usage limits. The Pro tier only makes sense if you run heavy workloads all day — large codebases, long research sessions or team usage.",
      "Our tip: if you mainly use ChatGPT for study, writing and light coding, Plus is more than enough. Grab it from our store at the best price and it activates on your own email within minutes.",
    ],
    featured: true,
  },
  {
    id: "gemini-3-ultra",
    tag: "AI Tools",
    date: "Sep 15, 2026",
    read: "3 min read",
    title: "Google Gemini 3 Ultra rolls out — deeper integration with Android & Workspace",
    excerpt:
      "Gemini 3 Ultra is now deeply wired into Gmail, Docs and Android. We break down the new features and how it compares to ChatGPT.",
    body: [
      "Google's Gemini 3 Ultra update focuses on integration: drafting emails directly in Gmail, summarising long Docs, generating Sheets formulas, and on-device assistance on Android flagships.",
      "Compared to ChatGPT, Gemini shines when your life already lives inside Google Workspace. For pure reasoning and coding, many users still keep both — which is exactly why combo deals exist.",
      "Gemini Advanced subscriptions are available in our store with instant activation on your own Google account.",
    ],
  },
  {
    id: "claude-45-sonnet",
    tag: "AI Tools",
    date: "Sep 12, 2026",
    read: "3 min read",
    title: "Claude Sonnet 4.5: the new favourite for developers",
    excerpt:
      "Anthropic's latest Sonnet is topping coding benchmarks. Here's why developers are switching — and when Claude beats ChatGPT.",
    body: [
      "Anthropic's Claude Sonnet 4.5 has quickly become the developer community's favourite for agentic coding, long refactoring sessions and instruction-following. It handles large repositories with fewer mistakes and produces cleaner diffs.",
      "Where Claude really wins: multi-hour coding tasks, careful document analysis, and writing that sounds human. Where ChatGPT still leads: ecosystem, plugins and multimodal tools.",
      "Claude Pro is in stock now — delivered instantly with warranty.",
    ],
  },
  {
    id: "midjourney-v8",
    tag: "Creative",
    date: "Sep 9, 2026",
    read: "4 min read",
    title: "Midjourney V8: photorealism takes another leap",
    excerpt:
      "The V8 model delivers near-photographic results, better text rendering and consistent characters. A quick look at what's new for designers.",
    body: [
      "Midjourney V8 is the biggest visual jump since V5. Faces, hands and fabric now hold up at full resolution, and in-image text is finally reliable enough for posters and thumbnails.",
      "The new character-consistency tools let you keep the same person across a whole campaign — a game changer for brand and social-media designers.",
      "If you create content for clients, the Standard plan with relaxed mode is usually the best value. Check the store for current stock and pricing.",
    ],
  },
  {
    id: "ai-tools-students",
    tag: "Guides",
    date: "Sep 5, 2026",
    read: "5 min read",
    title: "Best AI tools for students in 2026 — study smarter, not harder",
    excerpt:
      "From note-taking to research and presentations, these AI subscriptions give students the biggest advantage for the lowest price.",
    body: [
      "Students get more from AI tools than almost anyone else — if they pick the right ones. Our top picks: ChatGPT Plus for explanations and essay structuring, Perplexity Pro for cited research, and Notion AI for organised notes.",
      "A smart combo costs less per month than a single restaurant meal, and saves hours every week. Buy during exams season and the payoff is immediate.",
      "All student-friendly plans in our store come with full warranty and instant delivery — perfect when a deadline is tonight.",
    ],
  },
  {
    id: "price-update-sept",
    tag: "Updates",
    date: "Sep 1, 2026",
    read: "2 min read",
    title: "September price update: lower rates on AI combo packages",
    excerpt:
      "We've renegotiated supplier rates — ChatGPT, Gemini and combo packages are now cheaper, with the same instant delivery and warranty.",
    body: [
      "Good news: our supplier rates dropped this month, and we're passing the savings straight to you. AI combo packages (ChatGPT + Gemini + more) saw the biggest cuts.",
      "Existing customers: your active subscriptions are unaffected — warranties continue as normal. New orders simply get the better price automatically.",
      "Follow our Telegram channel for flash deals — the best discounts rarely last more than 48 hours.",
    ],
  },
];

const TAGS = ["All", ...Array.from(new Set(POSTS.map((p) => p.tag)))];

function BlogPage() {
  const t = useT();
  const [tag, setTag] = useState("All");
  const [openId, setOpenId] = useState<string | null>(POSTS[0]?.id ?? null);

  const posts = tag === "All" ? POSTS : POSTS.filter((p) => p.tag === tag);
  const featured = tag === "All" ? POSTS.find((p) => p.featured) : undefined;
  const rest = featured ? posts.filter((p) => p.id !== featured.id) : posts;

  return (
    <StoreShell>
      <section className="relative isolate overflow-hidden border-b border-border">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(65% 60% at 50% 0%, color-mix(in oklab, var(--primary) 14%, transparent), transparent 70%)",
          }}
        />
        <div className="relative mx-auto max-w-4xl px-4 py-14 text-center sm:py-16">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
            <Newspaper className="h-3.5 w-3.5" /> {t("Blog & updates")}
          </span>
          <h1 className="mt-5 text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-5xl">
            {t("AI tools news, guides & deals")}
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base text-muted-foreground sm:text-lg">
            {t("New model releases, price drops and buying guides — everything you need to pick the right subscription.")}
          </p>
        </div>
      </section>

      {/* Tag filter */}
      <section className="mx-auto max-w-5xl px-4 pt-8">
        <div className="flex flex-wrap items-center justify-center gap-2">
          {TAGS.map((tName) => (
            <button
              key={tName}
              type="button"
              onClick={() => setTag(tName)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-medium transition ${
                tag === tName
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground"
              }`}
            >
              <Tag className="h-3.5 w-3.5" />
              {t(tName)}
            </button>
          ))}
        </div>
      </section>

      {/* Featured */}
      {featured && (
        <section className="mx-auto max-w-5xl px-4 pt-8">
          <PostCard post={featured} featured open={openId === featured.id} onToggle={() => setOpenId(openId === featured.id ? null : featured.id)} />
        </section>
      )}

      {/* Grid */}
      <section className="mx-auto max-w-5xl px-4 py-10">
        <div className="grid gap-4 sm:grid-cols-2">
          {rest.map((p) => (
            <PostCard key={p.id} post={p} open={openId === p.id} onToggle={() => setOpenId(openId === p.id ? null : p.id)} />
          ))}
        </div>
        {posts.length === 0 && (
          <p className="py-12 text-center text-sm text-muted-foreground">{t("No posts in this category yet.")}</p>
        )}
      </section>

      {/* CTA */}
      <section className="border-t border-border bg-card/40">
        <div className="mx-auto max-w-4xl px-4 py-12 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/12 text-primary">
            <Sparkles className="h-6 w-6" />
          </span>
          <h2 className="mt-4 text-2xl font-bold tracking-tight">{t("Found a tool you like?")}</h2>
          <p className="mx-auto mt-2 max-w-lg text-sm text-muted-foreground">
            {t("Every subscription in our store is delivered instantly, with warranty included.")}
          </p>
          <Link
            to="/store"
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
          >
            {t("Browse the store")} <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </StoreShell>
  );
}

function PostCard({
  post,
  open,
  onToggle,
  featured,
}: {
  post: Post;
  open: boolean;
  onToggle: () => void;
  featured?: boolean;
}) {
  const t = useT();
  return (
    <article
      className={`group rounded-2xl border bg-card transition hover:border-primary/50 hover:card-glow ${
        featured ? "border-primary/40" : "border-border"
      }`}
    >
      <button type="button" onClick={onToggle} className="block w-full p-5 text-left sm:p-6">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full bg-primary/12 px-2.5 py-1 font-semibold text-primary">{t(post.tag)}</span>
          {featured ? (
            <span className="rounded-full bg-amber-500/15 px-2.5 py-1 font-semibold text-amber-500">{t("Featured")}</span>
          ) : null}
          <span className="inline-flex items-center gap-1 text-muted-foreground">
            <CalendarDays className="h-3.5 w-3.5" /> {post.date}
          </span>
          <span className="text-muted-foreground">· {t(post.read)}</span>
        </div>
        <h2 className={`mt-3 font-bold tracking-tight group-hover:text-primary ${featured ? "text-xl sm:text-2xl" : "text-lg"}`}>
          {t(post.title)}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{t(post.excerpt)}</p>
        <span className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary">
          {open ? t("Show less") : t("Read more")}
          {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </span>
      </button>
      {open && (
        <div className="space-y-3 border-t border-border/60 px-5 py-4 sm:px-6">
          {post.body.map((para, i) => (
            <p key={i} className="text-sm leading-relaxed text-muted-foreground">
              {t(para)}
            </p>
          ))}
          <Link to="/store" className="inline-flex items-center gap-1 pt-1 text-sm font-semibold text-primary hover:underline">
            {t("See related products")} <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}
    </article>
  );
}

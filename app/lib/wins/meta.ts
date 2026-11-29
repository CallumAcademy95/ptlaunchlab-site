// Meta ad numbers for the CRM Wins page. READ ONLY (GET insights); no writes to Meta from here.
// Token: META_ADS_READ_TOKEN (the ads_read token), falling back to META_ACCESS_TOKEN.

const BASE = "https://graph.facebook.com/v21.0";

export const WIN_CAMPAIGNS = [
  { id: "52587418402518", label: "Podcast (traffic, £5/day)" },
  { id: "52575126214918", label: "Career Planner evergreen (£30/day)" },
] as const;

/** Custom conversions set up 29 Nov 2026 on pixel 1133525198707842. */
const LISTEN_CLICK = "offsite_conversion.custom.1472379235076201";
const PODCAST_PLAY = "offsite_conversion.custom.2198168484072290";

export interface AdStats {
  adName: string;
  spend: number;
  impressions: number;
  linkClicks: number;
  landingPageViews: number;
  leads: number;
  listenClicks: number;
  plays: number;
}

export interface CampaignStats {
  id: string;
  label: string;
  ads: AdStats[];
  total: AdStats;
}

type Action = { action_type: string; value: string };
type Row = { ad_name: string; spend?: string; impressions?: string; inline_link_clicks?: string; actions?: Action[] };

const num = (x: unknown) => (Number.isFinite(Number(x)) ? Number(x) : 0);
const act = (a: Action[] | undefined, type: string) => num(a?.find((x) => x.action_type === type)?.value);

export function toStats(r: Row): AdStats {
  return {
    adName: r.ad_name,
    spend: num(r.spend),
    impressions: num(r.impressions),
    linkClicks: num(r.inline_link_clicks),
    landingPageViews: act(r.actions, "landing_page_view"),
    leads: act(r.actions, "lead") || act(r.actions, "offsite_conversion.fb_pixel_lead"),
    listenClicks: act(r.actions, LISTEN_CLICK),
    plays: act(r.actions, PODCAST_PLAY),
  };
}

export function sumStats(rows: AdStats[], name = "Total"): AdStats {
  const t: AdStats = { adName: name, spend: 0, impressions: 0, linkClicks: 0, landingPageViews: 0, leads: 0, listenClicks: 0, plays: 0 };
  for (const r of rows) for (const k of Object.keys(t) as (keyof AdStats)[]) if (k !== "adName") (t[k] as number) += r[k] as number;
  return t;
}

export async function campaignStats(preset: "last_7d" | "last_30d"): Promise<{ campaigns: CampaignStats[]; problem: string | null }> {
  const token = process.env.META_ADS_READ_TOKEN || process.env.META_ACCESS_TOKEN;
  if (!token) return { campaigns: [], problem: "No Meta read token is set (META_ADS_READ_TOKEN)." };
  try {
    const campaigns = await Promise.all(
      WIN_CAMPAIGNS.map(async (c) => {
        const u = new URL(`${BASE}/${c.id}/insights`);
        u.searchParams.set("level", "ad");
        u.searchParams.set("date_preset", preset);
        u.searchParams.set("fields", "ad_name,spend,impressions,inline_link_clicks,actions");
        u.searchParams.set("limit", "100");
        const res = await fetch(u, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
        const json = (await res.json()) as { data?: Row[]; error?: { message: string } };
        if (json.error) throw new Error(json.error.message);
        const ads = (json.data ?? []).map(toStats).sort((a, b) => b.spend - a.spend);
        return { id: c.id, label: c.label, ads, total: sumStats(ads) };
      }),
    );
    return { campaigns, problem: null };
  } catch (e) {
    return { campaigns: [], problem: `Meta: ${e instanceof Error ? e.message : String(e)}` };
  }
}

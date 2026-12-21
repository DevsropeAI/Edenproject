export const funnelPrefix = '/sales-funnel';
export const backendUrl = () => (process.env.EDEN_API_URL || 'http://127.0.0.1:3001/api').replace(/\/$/, '');

export type Service = {
  name: string; kind: string; headline: string; description: string; availability: string;
  image: string; portfolio: string; benefits: string; faq: string; seo: string; cta: string; areas: string; questions: string;
};
export type FunnelConfig = {
  enabled: boolean; season: string; phone: string; areas: string; banner: string; cta: string;
  seasons: Record<string,{title: string; description: string; image: string; video: string; featured: string[]; banner?: string; cta?: string}>;
  services: Record<string,Service>;
};
export async function funnelConfig(timeout = 850): Promise<FunnelConfig | null> {
  try {
    const response = await fetch(backendUrl()+'/sales-funnel',{cache:'no-store',signal:AbortSignal.timeout(timeout)});
    if (!response.ok) return null;
    const config = await response.json() as FunnelConfig;
    return config?.enabled === true && config.seasons?.[config.season] && config.services ? config : null;
  } catch {
    return null;
  }
}

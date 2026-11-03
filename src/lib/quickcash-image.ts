import banner from "@/assets/quickcash-payment-methods-updated.png.asset.json";

// Self-hosted domains do not serve Lovable's asset gateway.
export const quickcashBannerUrl = new URL(banner.url, "https://joyful-gleam-weave.lovable.app").href;

export function resolveQuickCashBanner(uploadedUrl?: string) {
  return uploadedUrl?.trim() || quickcashBannerUrl;
}
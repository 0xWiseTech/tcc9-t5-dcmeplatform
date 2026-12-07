export function getEventCampaignId(args: unknown): string | null {
  if (
    typeof args !== "object" ||
    args === null ||
    Array.isArray(args)
  ) {
    return null;
  }

  const campaignId = (args as Record<string, unknown>).campaignId;

  if (
    typeof campaignId !== "string" ||
    !/^[1-9]\d*$/.test(campaignId)
  ) {
    return null;
  }

  return campaignId;
}

export function isCampaignEventBlocked(
  args: unknown,
  blockedCampaignIds: ReadonlySet<string>
): boolean {
  const campaignId = getEventCampaignId(args);

  return campaignId !== null && blockedCampaignIds.has(campaignId);
}

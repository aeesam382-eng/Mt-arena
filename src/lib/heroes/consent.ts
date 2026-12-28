export function shouldCancelUnpublishedImageContent(input: {
  imageOwnerUserId: string;
  consentUserId: string;
  consentAllowsImage: boolean;
  contentStatus: "DRAFT" | "SCHEDULED" | "PUBLISHING" | "PUBLISHED" | "CANCELLED";
  containsImageVersion?: string | null;
  currentImageVersion?: string | null;
}): boolean {
  if (input.imageOwnerUserId !== input.consentUserId || input.consentAllowsImage) return false;
  if (input.contentStatus === "PUBLISHED" || input.contentStatus === "CANCELLED") return false;
  if (input.containsImageVersion && input.currentImageVersion && input.containsImageVersion !== input.currentImageVersion) return false;
  return true;
}

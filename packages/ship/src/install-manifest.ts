/**
 * iOS enterprise OTA install manifest (#388 / #400).
 * Consumed as itms-services://?action=download-manifest&url=<absolute-https-plist>
 */
import type { CandidateMetadata } from "./types.js";

function escXml(s: string): string {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export type InstallManifestInput = {
  digest: string;
  /** Absolute URL to the IPA (or blob) — must be HTTPS for production itms. */
  packageUrl: string;
  title: string;
  bundleIdentifier: string;
  bundleVersion: string;
};

export function buildIosInstallPlist(input: InstallManifestInput): string {
  const title = escXml(input.title);
  const bid = escXml(input.bundleIdentifier);
  const ver = escXml(input.bundleVersion);
  const url = escXml(input.packageUrl);
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>items</key>
  <array>
    <dict>
      <key>assets</key>
      <array>
        <dict>
          <key>kind</key>
          <string>software-package</string>
          <key>url</key>
          <string>${url}</string>
        </dict>
      </array>
      <key>metadata</key>
      <dict>
        <key>bundle-identifier</key>
        <string>${bid}</string>
        <key>bundle-version</key>
        <string>${ver}</string>
        <key>kind</key>
        <string>software</string>
        <key>title</key>
        <string>${title}</string>
      </dict>
    </dict>
  </array>
</dict>
</plist>
`;
}

/** Derive plist fields from candidate metadata + request absolute origin. */
export function installManifestFromCandidate(
  cand: CandidateMetadata | undefined,
  digest: string,
  origin: string,
  opts?: { bundle_id?: string },
): InstallManifestInput {
  const packageUrl = `${origin.replace(/\/$/, "")}/v1/blobs/${encodeURIComponent(digest)}`;
  const title =
    cand?.release_id?.trim() ||
    cand?.update_id?.trim() ||
    `host-${digest.slice(0, 12)}`;
  const bundleIdentifier =
    opts?.bundle_id?.trim() ||
    (typeof (cand as { bundle_id?: string } | undefined)?.bundle_id === "string"
      ? (cand as { bundle_id?: string }).bundle_id!.trim()
      : "") ||
    "com.example.app";
  const bundleVersion = cand?.release_id?.trim() || "0.0.0";
  return {
    digest,
    packageUrl,
    title,
    bundleIdentifier,
    bundleVersion,
  };
}

export function itmsServicesUrl(absolutePlistUrl: string): string {
  return `itms-services://?action=download-manifest&url=${encodeURIComponent(absolutePlistUrl)}`;
}

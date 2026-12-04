import { describe, expect, it } from "vitest";
import { namespaceManifest, ownedByNamespace } from "./manifests.js";

describe("ownedByNamespace", () => {
  it("adds the parent namespace as owner and keeps the rest", () => {
    const manifest = namespaceManifest("user-alice", "owner-1");

    const owned = ownedByNamespace(manifest, { name: "platform", uid: "uid-1" });

    expect(owned.metadata).toEqual({
      ...manifest.metadata,
      ownerReferences: [{ apiVersion: "v1", kind: "Namespace", name: "platform", uid: "uid-1" }],
    });
  });
});

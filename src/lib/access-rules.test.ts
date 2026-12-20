import { describe, it, expect } from "vitest"
import {
  accessibleAncestorCount,
  archiveVerdict,
  canManageSharing,
  deletionVerdict,
  resolveRole,
  restoreVerdict,
  rootOwnerId,
  type ChainNode,
} from "./access-rules"

// Chains are listed from the document itself up to the root page.
const node = (
  id: string,
  ownerId: string,
  collabRole: ChainNode["collabRole"] = null
): ChainNode => ({ id, ownerId, collabRole })

describe("resolveRole", () => {
  it("gives the owner of the page OWNER", () => {
    expect(resolveRole([node("d", "me")], "me")).toBe("OWNER")
  })

  it("inherits a collaboration from an ancestor", () => {
    const chain = [node("child", "owner"), node("root", "owner", "EDITOR")]
    expect(resolveRole(chain, "me")).toBe("EDITOR")
  })

  it("inherits ownership of an ancestor", () => {
    const chain = [node("child", "editor"), node("root", "me")]
    expect(resolveRole(chain, "me")).toBe("OWNER")
  })

  it("keeps inherited ownership when a lower direct role exists on the page", () => {
    const chain = [node("child", "editor", "VIEWER"), node("root", "me")]
    expect(resolveRole(chain, "me")).toBe("OWNER")
  })

  it("takes the higher of a direct and an inherited collaboration", () => {
    const up = [node("child", "o", "EDITOR"), node("root", "o", "VIEWER")]
    const down = [node("child", "o", "VIEWER"), node("root", "o", "EDITOR")]
    expect(resolveRole(up, "me")).toBe("EDITOR")
    expect(resolveRole(down, "me")).toBe("EDITOR")
  })

  it("works at any depth", () => {
    const chain = Array.from({ length: 40 }, (_, i) => node(`n${i}`, "editor"))
    chain.push(node("root", "owner", "VIEWER"))
    expect(resolveRole(chain, "me")).toBe("VIEWER")
  })

  it("returns null without any grant", () => {
    expect(resolveRole([node("d", "o"), node("root", "o")], "me")).toBeNull()
  })
})

describe("rootOwnerId", () => {
  it("is the owner of the topmost page", () => {
    expect(rootOwnerId([node("c", "editor"), node("root", "owner")])).toBe("owner")
  })
})

describe("accessibleAncestorCount", () => {
  it("shows ancestors up to the topmost page that grants access", () => {
    const chain = [
      node("doc", "o"),
      node("parent", "o"),
      node("shared", "o", "VIEWER"),
      node("hidden-root", "o"),
    ]
    expect(accessibleAncestorCount(chain, "me")).toBe(2)
  })

  it("shows no ancestors when access comes from the page itself", () => {
    const chain = [node("doc", "o", "EDITOR"), node("root", "o")]
    expect(accessibleAncestorCount(chain, "me")).toBe(0)
  })

  it("shows every ancestor to the owner of the root", () => {
    const chain = [node("doc", "e"), node("mid", "e"), node("root", "me")]
    expect(accessibleAncestorCount(chain, "me")).toBe(2)
  })
})

describe("canManageSharing", () => {
  it("allows the owner of a root page", () => {
    expect(canManageSharing([node("root", "me")], "me")).toBe(true)
  })

  it("denies the owner of a page that lives in someone else's tree", () => {
    expect(canManageSharing([node("child", "me"), node("root", "o")], "me")).toBe(
      false
    )
  })

  it("allows the tree owner on a page created by a collaborator", () => {
    expect(canManageSharing([node("child", "e"), node("root", "me")], "me")).toBe(
      true
    )
  })
})

describe("deletionVerdict", () => {
  const base = { requesterId: "me", rootOwnerId: "me", isArchived: true }

  it("requires the page to be in the trash first", () => {
    expect(
      deletionVerdict({ ...base, isArchived: false, subtreeOwnerIds: ["me"] })
    ).toBe("not-archived")
  })

  it("allows deleting a subtree that only holds the requester's pages", () => {
    expect(deletionVerdict({ ...base, subtreeOwnerIds: ["me", "me"] })).toBe("ok")
  })

  it("refuses when someone else's pages would be deleted with it", () => {
    expect(
      deletionVerdict({
        requesterId: "editor",
        rootOwnerId: "owner",
        isArchived: true,
        subtreeOwnerIds: ["editor", "owner"],
      })
    ).toBe("foreign-pages")
  })

  it("lets the owner of the tree delete collaborators' pages inside it", () => {
    expect(deletionVerdict({ ...base, subtreeOwnerIds: ["me", "editor"] })).toBe(
      "ok"
    )
  })
})

describe("restoreVerdict", () => {
  it("allows a restore when no ancestor is in the trash", () => {
    expect(
      restoreVerdict({
        requesterId: "me",
        rootOwnerId: "o",
        archivedAncestorOwnerIds: [],
      })
    ).toBe("ok")
  })

  it("allows restoring archived ancestors the requester owns", () => {
    expect(
      restoreVerdict({
        requesterId: "me",
        rootOwnerId: "me",
        archivedAncestorOwnerIds: ["me"],
      })
    ).toBe("ok")
  })

  it("refuses to pull someone else's page out of the trash", () => {
    expect(
      restoreVerdict({
        requesterId: "editor",
        rootOwnerId: "owner",
        archivedAncestorOwnerIds: ["owner"],
      })
    ).toBe("parent-archived")
  })
})

describe("archiveVerdict", () => {
  it("lets a user trash a subtree that only holds their own pages", () => {
    expect(
      archiveVerdict({
        requesterId: "editor",
        rootOwnerId: "owner",
        subtreeOwnerIds: ["editor", "editor"],
      })
    ).toBe("ok")
  })

  it("refuses when someone else's pages would go to the trash with it", () => {
    expect(
      archiveVerdict({
        requesterId: "editor",
        rootOwnerId: "owner",
        subtreeOwnerIds: ["editor", "owner"],
      })
    ).toBe("foreign-pages")
  })

  it("lets the tree owner trash anything inside the tree", () => {
    expect(
      archiveVerdict({
        requesterId: "owner",
        rootOwnerId: "owner",
        subtreeOwnerIds: ["editor", "owner"],
      })
    ).toBe("ok")
  })
})

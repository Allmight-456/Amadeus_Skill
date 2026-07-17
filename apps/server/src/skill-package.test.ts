import { readFileSync } from "node:fs";
import path from "node:path";
import { parse } from "yaml";
import { describe, expect, it } from "vitest";
import { REPO_ROOT, SKILL_CANDIDATES_DIR } from "./config.js";

const skillName = "fix-sqlalchemy-detached-instance";
const packageDirectory = path.join(SKILL_CANDIDATES_DIR, skillName);

describe("root skill candidate governance", () => {
  it("keeps a complete Agent Skill package in the visible candidate registry", () => {
    const skillFile = readFileSync(
      path.join(packageDirectory, "SKILL.md"),
      "utf8",
    );
    const frontmatter = skillFile.match(/^---\n([\s\S]*?)\n---\n/);

    expect(frontmatter).not.toBeNull();
    const metadata = parse(frontmatter?.[1] ?? "") as Record<string, string>;
    expect(metadata.name).toBe(skillName);
    expect(metadata.description).toContain("DetachedInstanceError");
    expect(metadata.description).toContain("do not use");
    expect(Object.keys(metadata).sort()).toEqual(["description", "name"]);

    expect(skillFile).toContain("references/diagnosis.md");
    expect(skillFile).toContain("Do not globally set `expire_on_commit=False`");
    expect(
      readFileSync(
        path.join(packageDirectory, "references", "diagnosis.md"),
        "utf8",
      ),
    ).toContain("Select the repair boundary");

    const interfaceConfig = parse(
      readFileSync(
        path.join(packageDirectory, "agents", "openai.yaml"),
        "utf8",
      ),
    ) as {
      interface: { default_prompt: string; short_description: string };
    };
    expect(interfaceConfig.interface.default_prompt).toContain(`$${skillName}`);
    expect(interfaceConfig.interface.short_description.length).toBeLessThanOrEqual(
      64,
    );
  });

  it("blocks runtime transfer until both value and human gates pass", () => {
    const registry = parse(
      readFileSync(path.join(REPO_ROOT, "skills", "registry.yaml"), "utf8"),
    ) as {
      policy: {
        require_human_approval_before_runtime_transfer: boolean;
        require_promotion_gate_before_runtime_transfer: boolean;
      };
      skills: Array<{
        name: string;
        human_approved: boolean;
        promotion_eligible: boolean;
        value_gate: { status: string };
        runtime_transfer: { status: string };
      }>;
    };
    const entry = registry.skills.find((skill) => skill.name === skillName);

    expect(registry.policy.require_human_approval_before_runtime_transfer).toBe(
      true,
    );
    expect(registry.policy.require_promotion_gate_before_runtime_transfer).toBe(
      true,
    );
    expect(entry).toMatchObject({
      human_approved: false,
      promotion_eligible: false,
      value_gate: { status: "failed" },
      runtime_transfer: { status: "blocked" },
    });
  });
});

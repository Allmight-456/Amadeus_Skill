import type { LifecycleStatus } from "@amadeus/contracts";
import { listSkills, setSkillStatus } from "./db.js";

const allowed: Record<LifecycleStatus, LifecycleStatus[]> = {
  candidate: ["evaluating", "retired"],
  evaluating: ["active", "candidate"],
  active: [
    "regression_protected",
    "rolled_back",
    "deprecated",
    "retirement_candidate",
  ],
  regression_protected: ["active", "rolled_back", "retirement_candidate"],
  rolled_back: ["candidate", "active"],
  deprecated: ["retirement_candidate", "active"],
  retirement_candidate: ["retired", "active"],
  retired: ["active"],
};

export function transitionSkill(input: {
  skillId: string;
  target: LifecycleStatus;
  actorId: string;
  rationale: string;
}): void {
  const skill = listSkills().find((value) => value.id === input.skillId);
  if (!skill) throw new Error("Skill not found");
  const current = skill.status as LifecycleStatus;
  if (!allowed[current]?.includes(input.target)) {
    throw new Error(`Invalid lifecycle transition: ${current} -> ${input.target}`);
  }
  if (!input.rationale.trim()) {
    throw new Error("Lifecycle changes require a reviewer rationale.");
  }
  setSkillStatus(input.skillId, input.target, input.actorId, input.rationale);
}

export function allowedTransitions(status: LifecycleStatus): LifecycleStatus[] {
  return allowed[status] ?? [];
}

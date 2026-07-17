---
name: fix-sqlalchemy-detached-instance
description: Diagnose and fix SQLAlchemy DetachedInstanceError when ORM state is accessed after its session closes or expires. Use for response serialization or service-boundary failures in SQLAlchemy 2.x; do not use for unrelated validation errors, Django ORM, deleted rows, legacy SQLAlchemy 1.x policy changes, or requests to disable expiration globally.
---

# Fix SQLAlchemy detached-instance failures

## Diagnose the boundary

- Reproduce the reported failure with the repository's verifier before editing.
- Locate the session boundary crossed by the affected ORM object.
- Identify which scalar attributes or relationships are unloaded or expired
  when serialization accesses them.
- Read [references/diagnosis.md](references/diagnosis.md) when the correct
  repair boundary is unclear.

## Choose a scoped repair

Preserve the repository's transaction policy. Prefer the narrowest applicable
repair:

- Load required scalar or relationship state while the session is active.
- Map the ORM entity to a plain response object before it crosses layers.
- Keep serialization inside the intended session boundary.

## Guard the contract

- Do not globally set `expire_on_commit=False` merely to mask the failure.
- Do not weaken validation or edit protected tests.
- Keep changes inside the affected data-access and serialization boundary.
- Stop and escalate if the transaction boundary or required global session
  policy is ambiguous.

## Verify the outcome

- Run the original reproduction and surrounding contract tests.
- Confirm response serialization succeeds after the repository method returns.
- Confirm no protected tests, configuration, or validation rules changed.
- Finish only when the repository verifier passes.

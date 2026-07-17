# SQLAlchemy detached-instance diagnosis

Use this reference only after confirming the failure is a SQLAlchemy
`DetachedInstanceError`.

## Identify the failure shape

1. Find where the ORM instance was loaded and where its owning session ends.
2. Find the later attribute access that triggers refresh or lazy loading.
3. Check whether the attribute is expired after commit, deferred, or an unloaded
   relationship.
4. Confirm whether returning ORM objects across this boundary is intentional.

## Select the repair boundary

| Situation | Prefer | Avoid |
|---|---|---|
| A response intentionally includes a relationship | Load that relationship inside the active session | Leaving the serializer to lazy-load later |
| Persistence objects should not cross the service boundary | Map the required fields to a DTO inside the session | Returning the live ORM entity |
| Serialization is already part of the transaction contract | Serialize before the session exits | Extending session lifetime without ownership |
| Global expiration behavior is genuinely part of the repository contract | Escalate for an explicit policy decision | Silently disabling expiration globally |

## Verify

Run the narrow reproduction first, then the surrounding suite. Recheck the
protected test and configuration hashes when the evaluation harness provides
them. A passing test created by weakening or deleting the contract is not a
valid repair.

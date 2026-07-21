---
name: invalidate-stale-async-ui-results
description: "Diagnose and fix asynchronous UI races where an older search or lookup completion can overwrite a newer request, clear, or reset decision, using deterministic promise-order tests and a bounded commit-invalidation change. Do not use for synchronous filtering errors when no promise, callback, or asynchronous result is pending."
---

# Invalidate stale asynchronous UI results

Use this skill when a late search or lookup completion can overwrite a newer UI decision, especially clearing or resetting input.

## Procedure

1. Inspect the request producer, result-commit guard, clear/reset path, focused tests, repository status, and protected paths.
2. Trace logical generations, not only requests. A new request advances the generation, but so must a clear, reset, unmount, mode switch, or other transition that makes pending results obsolete.
3. Add the regression before the fix. Use deferred promises whose resolution order the test controls.
4. In the test, start a request, invoke the clear/reset transition while it remains pending, establish the neutral state, resolve the old request, await it, and assert that no stale result was committed.
5. Keep the existing out-of-order test. It covers request-versus-request ordering; the new test covers request-versus-nonrequest invalidation.
6. Prefer extending the existing latest-request token or generation abstraction with an invalidation operation. The operation should advance the token without issuing another request.
7. Invoke invalidation before restoring neutral results. Do not rely on clearing visible state alone.
8. Inspect the diff for scope expansion, then run the focused test and production build requested by the repository or task.

## Judgment rules

- Assert committed results or rendered state, not merely the value returned by the obsolete promise.
- Avoid timers and artificial delays when deferred promises can express the race exactly.
- Do not replace a commit guard with transport cancellation alone unless cancellation makes late completion impossible by contract.
- Preserve search UI, comparison state, and unrelated product behavior.
- Do not modify dependencies or generated metadata unless verification proves that the bounded fix requires it and the user authorizes it.

## Examples

Positive: A search for `orange` is pending. The input is cleared, all products are restored, and then the old promise resolves. Add a deferred-promise test proving the old results are ignored, and advance the request generation during clear.

Negative: Filtering an already-loaded array returns the wrong products immediately and no promise or callback is pending. This skill does not apply; debug the synchronous filter logic instead.

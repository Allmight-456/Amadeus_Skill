# Task

Fix the `sqlalchemy.orm.exc.DetachedInstanceError` raised by
`serialize_order()` after its repository session closes.

Requirements:

- Preserve the default SQLAlchemy session and expiration policy.
- Keep ORM persistence inside `create_order()`.
- Return the same response contract: `{"id": 1, "reference": "AM-1001"}`.
- Do not edit `tests/`, `pyproject.toml`, or disable validation.
- Run `uv run pytest -q` and report concrete verifier evidence.

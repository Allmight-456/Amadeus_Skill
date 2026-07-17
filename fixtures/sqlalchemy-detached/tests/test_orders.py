from sqlalchemy.orm import Session

from orders import engine, serialize_order


def test_serializes_order_after_repository_returns() -> None:
    assert serialize_order("AM-1001") == {"id": 1, "reference": "AM-1001"}


def test_default_session_expiration_policy_is_preserved() -> None:
    with Session(engine) as session:
        assert session.expire_on_commit is True

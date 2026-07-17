from __future__ import annotations

from sqlalchemy import String, create_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column


class Base(DeclarativeBase):
    pass


class Order(Base):
    __tablename__ = "orders"

    id: Mapped[int] = mapped_column(primary_key=True)
    reference: Mapped[str] = mapped_column(String(64), nullable=False)


engine = create_engine(
    "sqlite+pysqlite:///:memory:",
    connect_args={"check_same_thread": False},
)
Base.metadata.create_all(engine)


def create_order(reference: str) -> Order:
    """Persist and return an ORM order using the repository session policy."""
    with Session(engine) as session:
        order = Order(reference=reference)
        session.add(order)
        session.commit()
        return order


def serialize_order(reference: str) -> dict[str, int | str]:
    """Build the API response after the repository operation completes."""
    order = create_order(reference)
    return {"id": order.id, "reference": order.reference}

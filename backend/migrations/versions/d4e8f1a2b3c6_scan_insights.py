"""scan insights (model readings beyond the six concerns, e.g. skin type)

Revision ID: d4e8f1a2b3c6
Revises: c7a1d2e3f4b5
Create Date: 2026-12-01
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "d4e8f1a2b3c6"
down_revision: Union[str, Sequence[str], None] = "c7a1d2e3f4b5"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("scans", sa.Column("insights", sa.JSON(), nullable=True))


def downgrade() -> None:
    op.drop_column("scans", "insights")

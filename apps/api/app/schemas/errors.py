"""The body of an error the API returns on purpose (FastAPI's HTTPException)."""

from pydantic import BaseModel


class ErrorDetail(BaseModel):
    detail: str

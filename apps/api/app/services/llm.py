# MoniMata - zero-based budgeting for Nigerians
# Copyright (C) 2026  MoniMata Contributors
#
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Asking the user's own AI account a question, and getting JSON back.

Each provider has one small model, named here so that it changes without an app
update. Every call goes over plain HTTP, since the three differ only in the shape
of a request and its answer.

The key is only ever in a request's headers. What's raised and logged has the
provider, the HTTP status and the provider's error codes, never its message:
those can repeat part of a key.
"""

from __future__ import annotations

import json
import logging
from collections.abc import Callable, Iterator
from dataclasses import dataclass
from typing import Any, Literal

import httpx

from app.models.ai_key import AiProvider

logger = logging.getLogger(__name__)

# In seconds. A push about the Transaction waits for the answer, so it can't
# take long.
_WAIT = 20
# Room for a full batch's answers several times over.
_MAX_TOKENS = 8_000

Trouble = Literal[
    "refused",  # the key is wrong, was withdrawn, or may not use the model
    "no_credit",  # the account has to pay first
    "limited",  # the key works, but has made too many requests
    "down",  # the provider can't be reached, or failed
    "broken",  # our request or the answer to it was wrong: ours to fix
]


class AiError(Exception):
    def __init__(self, provider: AiProvider, trouble: Trouble, said: str = "") -> None:
        super().__init__(f"{provider}: {trouble} {said}".strip())
        self.provider = provider
        self.trouble = trouble


@dataclass(frozen=True)
class _Api:
    name: str
    model: str
    url: str
    headers: Callable[[str], dict[str, str]]
    # From the model, the instructions, the question and the answer's JSON schema.
    body: Callable[[str, str, str, dict[str, Any]], dict[str, Any]]
    # The pieces of a finished answer's text. Nothing for a refusal, or for one
    # that was cut off.
    text: Callable[[dict[str, Any]], Iterator[str]]


# ── Gemini: the Interactions API ─────────────────────────────────────────────


def _gemini_body(
    model: str, instructions: str, question: str, schema: dict[str, Any]
) -> dict[str, Any]:
    return {
        "model": model,
        "system_instruction": instructions,
        "input": question,
        "response_format": {"type": "text", "mime_type": "application/json", "schema": schema},
        "generation_config": {"max_output_tokens": _MAX_TOKENS, "thinking_level": "minimal"},
        "store": False,
    }


def _gemini_text(answer: dict[str, Any]) -> Iterator[str]:
    if answer["status"] == "completed":
        for step in answer["steps"]:
            if step["type"] == "model_output":
                yield from (part["text"] for part in step["content"] if part["type"] == "text")


# ── OpenAI: the Responses API ────────────────────────────────────────────────


def _openai_body(
    model: str, instructions: str, question: str, schema: dict[str, Any]
) -> dict[str, Any]:
    return {
        "model": model,
        "instructions": instructions,
        "input": question,
        "text": {
            "format": {"type": "json_schema", "name": "answer", "schema": schema, "strict": True}
        },
        "reasoning": {"effort": "none"},
        "max_output_tokens": _MAX_TOKENS,
        "store": False,
    }


def _openai_text(answer: dict[str, Any]) -> Iterator[str]:
    if answer["status"] == "completed":
        for item in answer["output"]:
            if item["type"] == "message":
                yield from (p["text"] for p in item["content"] if p["type"] == "output_text")


# ── Claude: the Messages API ─────────────────────────────────────────────────


def _anthropic_body(
    model: str, instructions: str, question: str, schema: dict[str, Any]
) -> dict[str, Any]:
    return {
        "model": model,
        "system": instructions,
        "messages": [{"role": "user", "content": question}],
        "output_config": {"format": {"type": "json_schema", "schema": schema}},
        "thinking": {"type": "disabled"},
        "max_tokens": _MAX_TOKENS,
    }


def _anthropic_text(answer: dict[str, Any]) -> Iterator[str]:
    if answer["stop_reason"] == "end_turn":
        yield from (block["text"] for block in answer["content"] if block["type"] == "text")


APIS: dict[AiProvider, _Api] = {
    "gemini": _Api(
        name="Gemini",
        model="gemini-3.5-flash-lite",
        url="https://generativelanguage.googleapis.com/v1beta/interactions",
        headers=lambda key: {"x-goog-api-key": key},
        body=_gemini_body,
        text=_gemini_text,
    ),
    "openai": _Api(
        name="OpenAI",
        model="gpt-6-luna",
        url="https://api.openai.com/v1/responses",
        headers=lambda key: {"Authorization": f"Bearer {key}"},
        body=_openai_body,
        text=_openai_text,
    ),
    "anthropic": _Api(
        name="Claude",
        model="claude-haiku-5-5",
        url="https://api.anthropic.com/v1/messages",
        headers=lambda key: {"x-api-key": key, "anthropic-version": "2023-06-01"},
        body=_anthropic_body,
        text=_anthropic_text,
    ),
}


# ── What went wrong ──────────────────────────────────────────────────────────


def _error(response: httpx.Response) -> dict[str, Any]:
    """The error of a failed request. Google puts some in a list."""
    try:
        body = response.json()
    except ValueError:
        return {}
    if isinstance(body, list):
        body = next(iter(body), None)
    error = body.get("error") if isinstance(body, dict) else None
    return error if isinstance(error, dict) else {}


def _failed(provider: AiProvider, response: httpx.Response) -> AiError:
    status, error = response.status_code, _error(response)
    details = error.get("details")
    codes = [error.get("type"), error.get("code"), error.get("status")]
    codes += [
        d.get("reason") for d in (details if isinstance(details, list) else []) if type(d) is dict
    ]
    said = {str(code).lower() for code in codes if code}

    trouble: Trouble
    if (
        status == 402
        # OpenAI says it with the status of too many requests, and Claude has
        # with that of a bad one.
        or said & {"insufficient_quota", "credit_balance_exhausted", "billing_error"}
        or "credit balance is too low" in str(error.get("message")).lower()
    ):
        trouble = "no_credit"
    elif status in (401, 403) or "api_key_invalid" in said:
        trouble = "refused"
    elif status == 429:
        trouble = "limited"
    elif status == 408 or status >= 500:
        trouble = "down"
    else:
        trouble = "broken"
    return AiError(provider, trouble, f"(HTTP {status}, {', '.join(sorted(said)) or 'no code'})")


# ── Asking ───────────────────────────────────────────────────────────────────


def ask(
    provider: AiProvider,
    key: str,
    instructions: str,
    question: str,
    schema: dict[str, Any],
    wait: float = _WAIT,
) -> Any:
    """The model's answer, as ``schema`` has it. Raises only ``AiError``."""
    api = APIS[provider]
    try:
        response = httpx.post(
            api.url,
            headers=api.headers(key),
            json=api.body(api.model, instructions, question, schema),
            timeout=httpx.Timeout(wait, connect=5),
        )
    except httpx.HTTPError as exc:
        raise AiError(provider, "down", f"({type(exc).__name__})") from None
    if response.status_code != 200:
        error = _failed(provider, response)
        if error.trouble == "broken":
            logger.error("The AI provider turned our request down. %s", error)
        raise error
    try:
        return json.loads("".join(api.text(response.json())))
    except (ValueError, KeyError, TypeError, AttributeError):
        logger.error("No usable answer from %s (%s)", api.name, api.model)
        raise AiError(provider, "broken", "(no usable answer)") from None

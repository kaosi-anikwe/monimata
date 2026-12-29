# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Anonymous counts from the app, passed on to our own Umami.

They're open to anyone, as most are made before there's an account, and
nothing here looks at who's asking or saves anything.
"""

from __future__ import annotations

from fastapi import APIRouter, BackgroundTasks, Request, status
from slowapi.util import get_remote_address

from app.core.limiter import limiter
from app.schemas.counts import OnboardingCountRequest, OnboardingPoint
from app.services import umami
from app.services.plan_templates import Goal, HeardFrom

router = APIRouter()  # /counts

# How Umami lists them.
REACHED = {
    OnboardingPoint.first_name: "Question 1: name",
    OnboardingPoint.heard_from: "Question 2: heard from",
    OnboardingPoint.goals: "Question 3: goals",
    OnboardingPoint.household: "Question 4: household",
    OnboardingPoint.debts: "Question 5: debts",
    OnboardingPoint.transport: "Question 6: transport",
    OnboardingPoint.fun: "Question 7: fun",
    OnboardingPoint.finished: "Questions finished",
    OnboardingPoint.create_account: "Reached: create account",
    OnboardingPoint.paywall: "Reached: paywall",
    OnboardingPoint.ready: "Reached: plan ready",
}
HEARD_FROM = {
    HeardFrom.friend_or_family: "Heard from: family or friend",
    HeardFrom.instagram: "Heard from: Instagram",
    HeardFrom.tiktok: "Heard from: TikTok",
    HeardFrom.x: "Heard from: X",
    HeardFrom.youtube: "Heard from: YouTube",
    HeardFrom.podcast: "Heard from: podcast",
    HeardFrom.other: "Heard from: somewhere else",
}
GOALS = {
    Goal.paycheck_to_paycheck: "Goal: stop living paycheck to paycheck",
    Goal.pay_off_debt: "Goal: pay off debt",
    Goal.save_for_something_big: "Goal: save for something big",
    Goal.less_money_stress: "Goal: stop stressing about money",
    Goal.guilt_free_spending: "Goal: spend without guilt",
}


@router.post("/onboarding", status_code=status.HTTP_204_NO_CONTENT)
@limiter.limit("60/minute", key_func=get_remote_address)
def count_onboarding(
    request: Request, body: OnboardingCountRequest, background: BackgroundTasks
) -> None:
    """Someone reached a step, and what they answered to the two we count.
    The app sends each point once from a phone."""
    names = [REACHED[body.reached]]
    if body.heard_from is not None:
        names.append(HEARD_FROM[body.heard_from])
    names += [GOALS[goal] for goal in dict.fromkeys(body.goals)]
    # After the answer has gone, so nobody waits for Umami.
    background.add_task(umami.count, names)

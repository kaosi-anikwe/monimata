// MoniMata - zero-based budgeting for Nigerians
// Copyright (C) 2026  MoniMata Contributors
//
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published
// by the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// This program is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU Affero General Public License for more details.
//
// You should have received a copy of the GNU Affero General Public License
// along with this program.  If not, see <https://www.gnu.org/licenses/>.
/**
 * Shared TypeScript interfaces used by both the mobile app and any TS tooling.
 *
 * Auto-generated API types (from FastAPI's OpenAPI spec) live in ./api.ts —
 * run `npm run generate:types` from the monorepo root to regenerate them.
 *
 * This file re-exports the generated types under friendly names so consumers
 * can write:
 *   import type { User, Transaction } from '@monimata/shared-types';
 * instead of the verbose bracket-notation form.
 */

export type { components, operations, paths } from './api';

import type { components } from './api';

// ── Plans ────────────────────────────────────────────────────────────────────
export type PlanSummary = components['schemas']['PlanSummary'];

// Together
export type Together = components['schemas']['TogetherResponse'];
export type TogetherMember = components['schemas']['TogetherMemberResponse'];
export type Person = components['schemas']['PersonResponse'];
export type PlanInvite = components['schemas']['InviteResponse'];
export type InvitePreview = components['schemas']['InvitePreviewResponse'];
export type Plan = components['schemas']['PlanResponse'];
export type PlanTemplateAnswers = components['schemas']['PlanTemplateRequest'];
export type OnboardingAnswers = components['schemas']['OnboardingAnswersRequest'];
export type PlanTemplate = components['schemas']['PlanTemplateResponse'];
export type PlanTemplateGroup = components['schemas']['TemplateGroupResponse'];

// ── Accounts ─────────────────────────────────────────────────────────────────
export type Account = components['schemas']['AccountResponse'];
export type AccountType = Account['account_type'];
export type AccountCreate = components['schemas']['AccountCreate'];
export type AccountUpdate = components['schemas']['AccountUpdate'];
export type CloseAccountPayload = components['schemas']['CloseRequest'];
export type SupportedBank = components['schemas']['SupportedBankResponse'];
export type AlertStatus = components['schemas']['AlertStatusResponse'];
export type Forwarding = components['schemas']['ForwardingResponse'];
export type HeldAlertGroup = components['schemas']['HeldGroupResponse'];

// ── Transactions ─────────────────────────────────────────────────────────────
export type Transaction = components['schemas']['TransactionResponse'];
export type TransactionSplit = components['schemas']['TransactionSplitResponse'];
export type TransactionSplitItem = components['schemas']['TransactionSplitItem'];
export type TransactionSplitPayload = components['schemas']['TransactionSplitRequest'];
export type ManualTransactionPayload = components['schemas']['ManualTransactionRequest'];
export type TransactionPatchPayload = components['schemas']['TransactionPatchRequest'];
export type TransactionListResponse = components['schemas']['TransactionListResponse'];
export type TransactionDetail = components['schemas']['TransactionDetailResponse'];
export type TransferCreatePayload = components['schemas']['TransferCreateRequest'];
export type TransferMarkPayload = components['schemas']['TransferMarkRequest'];
export type CategorySuggestion = components['schemas']['CategorySuggestion'];
export type TransactionEdited = components['schemas']['TransactionEditedResponse'];
export type TransactionSource = components['schemas']['TransactionSource'];
/** What a receipt says, to fill in the add or edit form with. */
export type ReceiptDraft = components['schemas']['ReceiptDraft'];
export type ReceiptRead = components['schemas']['ReceiptReadResponse'];
export type UploadPass = components['schemas']['UploadPassResponse'];

// ── Review ────────────────────────────────────────────────────────────────────
export type Review = components['schemas']['ReviewResponse'];
export type ReviewGroup = components['schemas']['ReviewGroup'];
export type ReviewCard = components['schemas']['ReviewCard'];
export type ReviewOffer = Pick<ReviewCard, 'category' | 'suggestions' | 'add'>;
export type ReviewCategory = components['schemas']['ReviewCategory'];
export type CategoryToAdd = components['schemas']['CategoryToAdd'];
export type ReviewDone = components['schemas']['ReviewDone'];

// ── Streak ────────────────────────────────────────────────────────────────────
export type Streak = components['schemas']['StreakResponse'];
export type StreakWeekDay = components['schemas']['StreakWeekDay'];

// ── Budget ────────────────────────────────────────────────────────────────────
export type BudgetResponse = components['schemas']['BudgetResponse'];
export type BudgetGroup = components['schemas']['BudgetGroupResponse'];
export type BudgetCategory = components['schemas']['BudgetCategoryResponse'];
export type TBBResponse = components['schemas']['TBBResponse'];
export type AssignBudgetPayload = components['schemas']['AssignRequest'];
export type AssignResponse = components['schemas']['AssignResponse'];
export type BudgetChangePayload = components['schemas']['BudgetChangeRequest'];
export type BudgetMovePayload = components['schemas']['MoveIn'];
export type BudgetChange = components['schemas']['BudgetChangeResponse'];
export type BudgetMove = components['schemas']['BudgetMoveResponse'];
export type BudgetMovesPage = components['schemas']['BudgetMovesPage'];
export type CategoryRef = components['schemas']['CategoryRef'];
export type AutoAssignStrategy = components['schemas']['AutoAssignStrategy'];
export type AutoAssignResponse = components['schemas']['AutoAssignResponse'];
export type UnderfundedCategory = components['schemas']['UnderfundedCategoryResponse'];

// ── Categories ────────────────────────────────────────────────────────────────
export type Category = components['schemas']['CategoryResponse'];
export type CategoryGroup = components['schemas']['CategoryGroupResponse'];
export type CategoryGroupWithCategories = components['schemas']['CategoryGroupWithCategories'];
export type CategoryCreatePayload = components['schemas']['CategoryCreate'];
export type CategoryUpdatePayload = components['schemas']['CategoryUpdate'];
export type CategoryGroupCreatePayload = components['schemas']['CategoryGroupCreate'];
export type CategoryGroupUpdatePayload = components['schemas']['CategoryGroupUpdate'];
export type CategoryTarget = components['schemas']['CategoryTargetResponse'];
export type CategoryTargetUpsert = components['schemas']['CategoryTargetUpsert'];
export type CategoryLayout = components['schemas']['CategoryLayout'];
export type GroupLayout = components['schemas']['GroupLayout'];
export type TopPriorities = components['schemas']['TopPriorities'];
export type EverydaySpending = components['schemas']['EverydaySpending'];
export type TargetFrequency = components['schemas']['TargetFrequency'];
export type TargetBehavior = components['schemas']['TargetBehavior'];

// ── Income ────────────────────────────────────────────────────────────────────
export type Income = components['schemas']['IncomeResponse'];
export type IncomeSource = components['schemas']['IncomeSourceResponse'];
export type IncomePayload = components['schemas']['IncomeRequest'];

// ── AI ────────────────────────────────────────────────────────────────────────
export type AiKey = components['schemas']['AiKeyResponse'];
export type AiProvider = AiKey['provider'];

// ── Nudges ────────────────────────────────────────────────────────────────────
export type Nudge = components['schemas']['NudgeResponse'];
export type NudgeListResponse = components['schemas']['NudgeListResponse'];
export type NudgeSettings = components['schemas']['NudgeSettingsResponse'];
export type NudgeSettingsUpdate = components['schemas']['NudgeSettingsUpdate'];
export type NudgeTriggerType = components['schemas']['NudgeTriggerType'];
export type NudgeScreen = components['schemas']['NudgeScreen'];
export type NudgeKind = components['schemas']['NudgeKind'];
export type UnreadCounts = components['schemas']['UnreadCounts'];
export type DSLNudgeContext = components['schemas']['DSLNudgeContext'];
export type OperationalNudgeContext = components['schemas']['OperationalNudgeContext'];
export type RegisterDevicePayload = components['schemas']['RegisterDeviceRequest'];

// ── Repeats ───────────────────────────────────────────────────────────────────
export type Repeat = components['schemas']['RepeatResponse'];
export type RepeatPayload = components['schemas']['RepeatRequest'];
export type RepeatFrequency = RepeatPayload['frequency'];

// ── Reports ───────────────────────────────────────────────────────────────────
export type ReflectOverview = components['schemas']['OverviewResponse'];
export type MonthSoFar = components['schemas']['MonthSoFar'];
export type SpendingReport = components['schemas']['SpendingResponse'];
export type SpendingPeriod = components['schemas']['SpendingPeriod'];
export type ReportRow = components['schemas']['ReportRow'];
export type ReportRest = components['schemas']['ReportRest'];
export type SpendingBy = components['schemas']['SpendingBy'];
export type FlowReport = components['schemas']['FlowResponse'];
export type FlowAverage = components['schemas']['FlowAverage'];
export type FlowPeriod = components['schemas']['FlowPeriod'];
export type NetWorthReport = components['schemas']['NetWorthResponse'];
export type NetWorthMonth = components['schemas']['NetWorthMonth'];
export type AgeOfMoneyReport = components['schemas']['AgeOfMoneyResponse'];
export type AgeOfMoneyMonth = components['schemas']['AgeOfMoneyMonth'];
export type RepeatsReport = components['schemas']['RepeatsResponse'];
export type ReportRepeat = components['schemas']['ReportRepeat'];

// ── Help ──────────────────────────────────────────────────────────────────────
export type Help = components['schemas']['Help'];
export type HelpArticle = components['schemas']['Article'];
export type HelpArticleSummary = components['schemas']['ArticleSummary'];
export type HelpBlock = HelpArticle['body'][number];
export type HelpText = components['schemas']['TextBlock'];
export type HelpVideo = components['schemas']['Video'];

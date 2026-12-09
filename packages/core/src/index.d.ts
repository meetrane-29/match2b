// SPDX-License-Identifier: AGPL-3.0-only

export type Status = 'matched' | 'check' | 'mismatch' | 'not_in_2b' | 'not_in_books';
export type Reason = 'exact' | 'number' | 'amount-date' | 'gstin';
export type Decision = 'confirm' | 'reject';

export interface Invoice {
  gstin: string;
  supplier: string;
  invoice: string;
  /** YYYY-MM-DD when it could be parsed, otherwise the original text */
  date: string | null;
  tax: number;
}

export interface Side extends Invoice {}

export interface Row {
  status: Status;
  reason: Reason | null;
  confirmed: boolean;
  /** Stable id. For a pair this is the key used in `decisions`. */
  id: string;
  gstin: string;
  supplier: string;
  books: Side | null;
  gstr2b: Side | null;
  /** books tax minus 2B tax */
  taxDiff: number | null;
  atRisk: number;
  duplicate: boolean;
}

export interface ReconcileOptions {
  tolerance?: number;
  dateWindowDays?: number;
  decisions?: Record<string, Decision>;
}

export interface Summary {
  total: number; matched: number; check: number; mismatch: number; not_in_2b: number; not_in_books: number;
  atRisk: number; underReview: number; booksTax: number; gstr2bTax: number; duplicates: number; matchedPct: number;
}

export interface ReminderGroup { gstin: string; supplier: string; items: Row[]; amount: number }
export interface ReminderContext { client: string; clientGstin?: string; period: string; firm: string }

export const STATUS: Readonly<{ MATCHED: 'matched'; CHECK: 'check'; MISMATCH: 'mismatch'; NOT_IN_2B: 'not_in_2b'; NOT_IN_BOOKS: 'not_in_books' }>;
export const STATUS_LABEL: Record<Status, string>;
export const REASON_LABEL: Record<Reason, string>;
export const REASON_SHORT: Record<Reason, string>;
export const DEFAULTS: Readonly<{ tolerance: number; dateWindowDays: number }>;
export const GSTIN_SHAPE: RegExp;

export function reconcile(books: Partial<Invoice>[] | Record<string, unknown>[], gstr2b: Partial<Invoice>[] | Record<string, unknown>[], opts?: ReconcileOptions): Row[];
export function summarize(rows: Row[]): Summary;
export function riskOf(row: Row): number;
export function toInvoice(raw: Record<string, unknown>): Invoice;
export function pairId(books: { gstin: string; key: string }, gstr2b: { gstin: string; key: string }): string;

export function invoiceKey(v: unknown): string;
export function coreNumber(v: unknown): string;
export function parseAmount(v: unknown): number;
export function parseDate(v: unknown): string | null;
export function formatDate(iso: string | null | undefined): string;
export function formatINR(n: number, decimals?: number): string;
export function dayGap(a: string | null, b: string | null): number;
export function round2(x: number): number;
export function cleanGstin(v: unknown): string;
export function panOf(gstin: string): string;
export function gstinCheckChar(first14: string): string | null;
export function validateGstin(v: unknown): { valid: boolean; shape: boolean; checksum: boolean; state: string | null; pan: string | null };

export function parseCsv(text: string): string[][];
export function parseGrid(grid: unknown[][]): { rows: Invoice[]; columns: Record<string, string | null>; headerRow: number; skipped: number };
export function parseGstr2bJson(input: string | object): { rows: Invoice[]; gstin: string | null; period: string | null };
export function pickSheet(names: string[]): string;
export function toCanonicalCsv(rows: Invoice[]): string;
export function csvCell(v: unknown): string;
export class ParseError extends Error {}

export function reportCsv(rows: Row[]): string;
export function reminderGroups(rows: Row[]): ReminderGroup[];
export function reminderText(group: ReminderGroup, ctx: ReminderContext): string;
export function reminderTemplateParams(group: ReminderGroup, ctx: ReminderContext, maxListLength?: number): string[];
export function whatsappLink(phone: string, text: string): string;

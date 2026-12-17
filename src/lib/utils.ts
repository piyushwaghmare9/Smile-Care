import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { differenceInYears, format, isValid, parseISO } from "date-fns";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function calculateAgeFromDob(dob: string | null | undefined): number | null {
  if (!dob) return null;
  const parsed = parseISO(dob);
  if (!isValid(parsed)) return null;
  const age = differenceInYears(new Date(), parsed);
  return age >= 0 && age <= 150 ? age : null;
}

export function formatDisplayDate(value: string | Date | null | undefined, pattern = "dd MMM yyyy"): string {
  if (!value) return "—";
  const dateObj = typeof value === "string" ? parseISO(value) : value;
  if (!isValid(dateObj)) return "—";
  return format(dateObj, pattern);
}

export function formatDisplayDateTime(value: string | Date | null | undefined): string {
  return formatDisplayDate(value, "dd MMM yyyy, hh:mm a");
}

export function formatPrescriptionDateParts(value: string | Date | null | undefined): {
  day: string;
  month: string;
  yearShort: string;
  full: string;
} {
  const dateObj = value ? (typeof value === "string" ? parseISO(value) : value) : new Date();
  const valid = isValid(dateObj) ? dateObj : new Date();
  return {
    day: format(valid, "dd"),
    month: format(valid, "MM"),
    yearShort: format(valid, "yy"),
    full: format(valid, "dd/MM/yyyy"),
  };
}

export function toDevanagariDigits(input: string): string {
  const map = ["०", "१", "२", "३", "४", "५", "६", "७", "८", "९"];
  return input.replace(/\d/g, (d) => map[Number(d)] ?? d);
}

export function escapeHtml(str: string | null | undefined): string {
  if (!str) return "";
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function getErrorMessage(error: unknown, fallback = "An unexpected error occurred"): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error) {
    return String((error as { message: unknown }).message);
  }
  return fallback;
}

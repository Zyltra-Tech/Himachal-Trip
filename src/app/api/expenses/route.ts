import { NextRequest, NextResponse } from "next/server";
import {
  handleApiError,
  requireSuperAdmin,
  requireTripAccess,
} from "@/lib/auth-guards";
import { createExpenseSchema } from "@/lib/validators";
import {
  createTripExpense,
  getTripExpenseLedger,
} from "@/lib/services/expenses";
import { checkRateLimit } from "@/lib/rate-limit";
import { publishTripEvent } from "@/lib/realtime";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const tripId = request.nextUrl.searchParams.get("tripId");
    const ctx = await requireTripAccess(tripId, request);
    const ledger = await getTripExpenseLedger(ctx.trip.id);

    return NextResponse.json({
      trip: {
        id: ctx.trip.id,
        name: ctx.trip.name,
      },
      isSuperAdmin: ctx.isSuperAdmin,
      currentMember: ctx.member
        ? {
            id: ctx.member.id,
            name: ctx.member.displayName,
          }
        : null,
      ...ledger,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = createExpenseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid expense data" },
        { status: 400 }
      );
    }

    const ctx = await requireSuperAdmin(parsed.data.tripId, request);
    const rate = checkRateLimit(
      `expense-create:${ctx.member?.id ?? "admin"}`,
      60,
      15 * 60 * 1000
    );
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many expense updates. Please wait a moment." },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds) },
        }
      );
    }

    const result = await createTripExpense(ctx, parsed.data);

    publishTripEvent({
      type: "expense_created",
      tripId: ctx.trip.id,
      actorName: result.payerName,
      timestamp: new Date().toISOString(),
      payload: {
        expenseId: result.expense.id,
        title: result.expense.title,
        amountPaise: result.expense.amountPaise,
      },
    });

    return NextResponse.json({ expense: result.expense }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

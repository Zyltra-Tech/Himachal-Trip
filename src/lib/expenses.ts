export interface ExpenseMember {
  id: string;
  name: string;
  contactNote?: string | null;
  status: "ACTIVE" | "DEACTIVATED" | "REMOVED";
}

export interface ExpenseInputRecord {
  id: string;
  amountPaise: number;
  paidByMemberId: string;
  shares: Array<{ memberId: string; sharePaise: number }>;
}

export interface SettlementInputRecord {
  id: string;
  fromMemberId: string;
  toMemberId: string;
  amountPaise: number;
}

export interface MemberBalanceSummary {
  memberId: string;
  name: string;
  contactNote?: string | null;
  totalPaidPaise: number;
  totalSharePaise: number;
  netBalancePaise: number;
}

export interface SimplifiedDebt {
  fromMemberId: string;
  fromName: string;
  fromContactNote?: string | null;
  toMemberId: string;
  toName: string;
  toContactNote?: string | null;
  amountPaise: number;
}

export function formatInrFromPaise(paise: number): string {
  const sign = paise < 0 ? "-" : "";
  const absRupees = Math.abs(paise) / 100;
  const hasDecimals = Math.abs(paise) % 100 !== 0;
  const formatted = absRupees.toLocaleString("en-IN", {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  });
  return `${sign}₹${formatted}`;
}

export function rupeesToPaise(rupees: number): number {
  return Math.round(rupees * 100);
}

/**
 * Splits an integer paise total across `count` participants without losing
 * or creating a single paisa due to rounding.
 */
export function splitEqualPaise(totalPaise: number, count: number): number[] {
  if (count <= 0) return [];
  const base = Math.floor(totalPaise / count);
  const remainder = totalPaise - base * count;
  return Array.from({ length: count }, (_, idx) =>
    idx < remainder ? base + 1 : base
  );
}

export function computeExpenseBalances(
  members: ExpenseMember[],
  expenses: ExpenseInputRecord[],
  settlements: SettlementInputRecord[]
): {
  totalSpendPaise: number;
  balances: MemberBalanceSummary[];
  simplifiedDebts: SimplifiedDebt[];
} {
  const memberMap = new Map<string, ExpenseMember>();
  const paidMap = new Map<string, number>();
  const shareMap = new Map<string, number>();
  const netMap = new Map<string, number>();

  for (const m of members) {
    memberMap.set(m.id, m);
    paidMap.set(m.id, 0);
    shareMap.set(m.id, 0);
    netMap.set(m.id, 0);
  }

  let totalSpendPaise = 0;

  for (const exp of expenses) {
    totalSpendPaise += exp.amountPaise;
    paidMap.set(
      exp.paidByMemberId,
      (paidMap.get(exp.paidByMemberId) ?? 0) + exp.amountPaise
    );
    netMap.set(
      exp.paidByMemberId,
      (netMap.get(exp.paidByMemberId) ?? 0) + exp.amountPaise
    );

    for (const share of exp.shares) {
      shareMap.set(
        share.memberId,
        (shareMap.get(share.memberId) ?? 0) + share.sharePaise
      );
      netMap.set(
        share.memberId,
        (netMap.get(share.memberId) ?? 0) - share.sharePaise
      );
    }
  }

  for (const st of settlements) {
    // When fromMember pays back toMember, fromMember's debt decreases (+), toMember's receivable decreases (-)
    netMap.set(
      st.fromMemberId,
      (netMap.get(st.fromMemberId) ?? 0) + st.amountPaise
    );
    netMap.set(
      st.toMemberId,
      (netMap.get(st.toMemberId) ?? 0) - st.amountPaise
    );
  }

  const balances: MemberBalanceSummary[] = members.map((m) => ({
    memberId: m.id,
    name: m.name,
    contactNote: m.contactNote,
    totalPaidPaise: paidMap.get(m.id) ?? 0,
    totalSharePaise: shareMap.get(m.id) ?? 0,
    netBalancePaise: netMap.get(m.id) ?? 0,
  }));

  // Greedy debt simplification
  const debtors: Array<{ memberId: string; amount: number }> = [];
  const creditors: Array<{ memberId: string; amount: number }> = [];

  for (const b of balances) {
    if (b.netBalancePaise < 0) {
      debtors.push({ memberId: b.memberId, amount: -b.netBalancePaise });
    } else if (b.netBalancePaise > 0) {
      creditors.push({ memberId: b.memberId, amount: b.netBalancePaise });
    }
  }

  debtors.sort((a, b) => b.amount - a.amount);
  creditors.sort((a, b) => b.amount - a.amount);

  const simplifiedDebts: SimplifiedDebt[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const transfer = Math.min(debtor.amount, creditor.amount);

    if (transfer > 0) {
      const fromMeta = memberMap.get(debtor.memberId);
      const toMeta = memberMap.get(creditor.memberId);
      simplifiedDebts.push({
        fromMemberId: debtor.memberId,
        fromName: fromMeta?.name ?? "Traveler",
        fromContactNote: fromMeta?.contactNote,
        toMemberId: creditor.memberId,
        toName: toMeta?.name ?? "Traveler",
        toContactNote: toMeta?.contactNote,
        amountPaise: transfer,
      });
    }

    debtor.amount -= transfer;
    creditor.amount -= transfer;
    if (debtor.amount === 0) i++;
    if (creditor.amount === 0) j++;
  }

  return {
    totalSpendPaise,
    balances,
    simplifiedDebts,
  };
}

/**
 * Extracts a clean WhatsApp phone number if `contactNote` contains digits
 * (defaults 10-digit Indian numbers to +91). Returns null if no phone is present.
 */
export function extractWhatsAppPhone(contactNote?: string | null): string | null {
  if (!contactNote) return null;
  const digits = contactNote.replace(/\D/g, "");
  if (digits.length === 10) {
    return `91${digits}`;
  }
  if (digits.length >= 11 && digits.length <= 15) {
    return digits;
  }
  return null;
}

export function buildPaymentWhatsAppUrl(input: {
  fromName: string;
  toName: string;
  fromContactNote?: string | null;
  amountPaise: number;
  tripName: string;
  expenseContext?: string;
}): string {
  const formattedAmount = formatInrFromPaise(input.amountPaise);
  const contextLine = input.expenseContext
    ? ` (${input.expenseContext})`
    : "";
  const message = `Hi ${input.fromName}! 🏔️ For ${input.tripName}${contextLine}, you need to pay ${formattedAmount} to ${input.toName}. Please send it when convenient and let us know so we can mark it settled!`;
  const phone = extractWhatsAppPhone(input.fromContactNote);
  return phone
    ? `https://wa.me/${phone}?text=${encodeURIComponent(message)}`
    : `https://wa.me/?text=${encodeURIComponent(message)}`;
}

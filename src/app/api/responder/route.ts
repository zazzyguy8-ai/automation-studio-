import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { buildPlan } from '@/lib/responder';

export const maxDuration = 120;

/**
 * Shop details in, install plan out. Nothing is stored and nothing is sent -
 * the plan is a worksheet for an install the operator performs by hand on the
 * customer's handset.
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { plan, notes } = await buildPlan(body, {
      withClaude: Boolean(body.with_claude),
      country: body.country === 'CZ' ? 'CZ' : 'SK',
    });
    return NextResponse.json({ plan, notes });
  } catch (err) {
    if (err instanceof ZodError) {
      // Field-path errors, because "Invalid input" on a twelve-field form is
      // not something the operator can act on.
      return NextResponse.json({
        error: 'Údaje servisu nie sú úplné.',
        fields: err.issues.map((i) => ({ path: i.path.join('.') || '(root)', message: i.message })),
      }, { status: 400 });
    }
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 400 });
  }
}

import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { error: 'Debes iniciar sesión para exportar tus datos.' },
      { status: 401 }
    );
  }

  const [
    profileRes,
    lessonProgressRes,
    grammarMasteryRes,
    vocabSrsRes,
    attemptsRes,
    reviewLogsRes,
    writingRes,
    supportRes,
    entitlementsRes,
    redemptionsRes,
    referralCodeRes,
    referralStatsRes,
  ] = await Promise.all([
    supabase.from('user_profiles').select('*').eq('user_id', user.id).maybeSingle(),
    supabase.from('user_lesson_progress').select('*').eq('user_id', user.id),
    supabase.from('user_grammar_mastery').select('*').eq('user_id', user.id),
    supabase.from('user_vocab_srs').select('*').eq('user_id', user.id),
    supabase
      .from('exercise_attempts')
      .select('id, exercise_id, given_answer, is_correct, duration_ms, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(2000),
    supabase
      .from('review_logs')
      .select('*')
      .eq('user_id', user.id)
      .order('reviewed_at', { ascending: false })
      .limit(2000),
    supabase.from('user_writing_submissions').select('*').eq('user_id', user.id),
    supabase
      .from('support_messages')
      .select('id, email, category, message, status, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false }),
    supabase.from('user_entitlements').select('*').eq('user_id', user.id),
    supabase.from('coupon_redemptions').select('*').eq('user_id', user.id),
    supabase
      .from('referral_codes')
      .select('code, created_at')
      .eq('user_id', user.id)
      .maybeSingle(),
    supabase.rpc('get_referral_stats'),
  ]);

  const payload = {
    exported_at: new Date().toISOString(),
    account: {
      id: user.id,
      email: user.email ?? null,
      created_at: user.created_at,
    },
    profile: profileRes.data ?? null,
    lesson_progress: lessonProgressRes.data ?? [],
    grammar_mastery: grammarMasteryRes.data ?? [],
    vocab_srs: vocabSrsRes.data ?? [],
    exercise_attempts: attemptsRes.data ?? [],
    review_logs: reviewLogsRes.data ?? [],
    writing_submissions: writingRes.data ?? [],
    support_messages: supportRes.data ?? [],
    entitlements: entitlementsRes.data ?? [],
    coupon_redemptions: redemptionsRes.data ?? [],
    referral: {
      code: referralCodeRes.data?.code ?? null,
      created_at: referralCodeRes.data?.created_at ?? null,
      invited_count: typeof referralStatsRes.data === 'number' ? referralStatsRes.data : 0,
    },
  };

  const today = new Date().toISOString().slice(0, 10);
  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="duolanguage-datos-${today}.json"`,
      'Cache-Control': 'no-store',
    },
  });
}

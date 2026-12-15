import { createServiceClient, requireAdmin } from './_admin-auth.js'

export const config = { runtime: 'edge' }

const VALID_ROLES = new Set(['admin', 'user'])

export default async function handler(req) {
  if (req.method !== 'POST') return json(405, { success: false, error: 'Method not allowed' })

  const { supabase, error: configError } = createServiceClient()
  if (configError) return json(500, { success: false, error: configError })

  const admin = await requireAdmin(req, supabase)
  if (!admin.ok) return json(admin.status, { success: false, error: admin.error })

  let body
  try {
    body = await req.json()
  } catch {
    return json(400, { success: false, error: 'Invalid JSON' })
  }

  const userId = body?.userId
  const role = body?.role
  if (!userId || !VALID_ROLES.has(role)) {
    return json(400, { success: false, error: 'Invalid userId or role' })
  }

  // An admin can't remove their own access, so nobody locks themselves out by mistake.
  if (userId === admin.user.id && role !== 'admin') {
    return json(400, { success: false, error: 'admin.cannotDemoteSelf' })
  }

  const { data: target, error: targetError } = await supabase
    .from('profiles')
    .select('id, email, role')
    .eq('id', userId)
    .single()

  if (targetError || !target) return json(404, { success: false, error: 'User not found' })
  if (target.role === role) return json(200, { success: true, user: target, unchanged: true })

  // Never leave the app with zero admins.
  if (target.role === 'admin' && role === 'user') {
    const { count, error: countError } = await supabase
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .eq('role', 'admin')
    if (countError) return json(500, { success: false, error: 'Failed to check admins' })
    if ((count ?? 0) <= 1) return json(400, { success: false, error: 'admin.cannotRemoveLastAdmin' })
  }

  const { data: updated, error: updateError } = await supabase
    .from('profiles')
    .update({ role })
    .eq('id', userId)
    .select('id, email, role')
    .single()

  if (updateError) {
    console.error('set-role update error:', updateError)
    return json(500, { success: false, error: 'admin.roleUpdateError' })
  }

  return json(200, { success: true, user: updated })
}

function json(status, data) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

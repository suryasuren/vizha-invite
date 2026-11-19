import assert from "node:assert/strict";
import type { PoolClient } from "pg";

export async function databaseSnapshot(client: PoolClient) {
  const timezone = (await client.query("SHOW TIME ZONE")).rows[0].TimeZone;
  await client.query("SELECT set_config('TimeZone','UTC',false)");
  try {
    return await snapshot(client);
  } finally {
    await client.query("SELECT set_config('TimeZone',$1,false)", [timezone]);
  }
}

async function snapshot(client: PoolClient) {
  const tables = (
    await client.query(
      "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename",
    )
  ).rows;
  const data = [];
  for (const { tablename } of tables) {
    assert.match(tablename, /^[a-z_][a-z0-9_]*$/);
    const result = await client.query(
      `SELECT count(*)::text AS count,encode(sha256(convert_to(coalesce(string_agg(r::text,E'\\n' ORDER BY r::text COLLATE "C"),''),'UTF8')),'hex') AS digest FROM "${tablename}" r`,
    );
    data.push({ table: tablename, ...result.rows[0] });
  }
  return {
    data,
    views: (
      await client.query(
        "SELECT viewname,viewowner,definition FROM pg_views WHERE schemaname='public' ORDER BY viewname",
      )
    ).rows,
    columns: (
      await client.query(
        "SELECT table_name,column_name,data_type,is_nullable,column_default FROM information_schema.columns WHERE table_schema='public' ORDER BY table_name,ordinal_position",
      )
    ).rows,
    constraints: (
      await client.query(
        "SELECT c.relname AS table_name,k.conname,pg_get_constraintdef(k.oid) AS definition FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' ORDER BY c.relname,k.conname",
      )
    ).rows,
    indexes: (
      await client.query(
        "SELECT tablename,indexname,indexdef FROM pg_indexes WHERE schemaname='public' ORDER BY tablename,indexname",
      )
    ).rows,
    policies: (
      await client.query(
        "SELECT tablename,policyname,permissive,roles,cmd,qual,with_check FROM pg_policies WHERE schemaname='public' ORDER BY tablename,policyname",
      )
    ).rows,
    permissions: (
      await client.query(
        "SELECT c.relname,c.relrowsecurity,c.relforcerowsecurity,(SELECT jsonb_agg(jsonb_build_object('grantor',a.grantor::regrole::text,'grantee',a.grantee::regrole::text,'privilege',a.privilege_type,'grantable',a.is_grantable) ORDER BY a.grantee,a.grantor,a.privilege_type) FROM aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a) AS acl FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','v') ORDER BY c.relname",
      )
    ).rows,
  };
}

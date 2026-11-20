-- Expose only immutable release identifiers; the application cannot read or
-- modify the migration ledger itself. The runner grants SELECT to its app role.
CREATE VIEW public.release_schema WITH (security_barrier=true) AS
  SELECT name,checksum FROM public.schema_migrations;
REVOKE ALL ON public.release_schema FROM PUBLIC;

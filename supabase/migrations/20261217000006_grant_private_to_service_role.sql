-- Smile Care: Grant service_role execute/usage on private schema helpers used in triggers

GRANT USAGE ON SCHEMA private TO service_role;
GRANT EXECUTE ON FUNCTION private.current_user_role() TO service_role;
GRANT EXECUTE ON FUNCTION private.is_active_user() TO service_role;
GRANT EXECUTE ON FUNCTION private.current_doctor_id() TO service_role;

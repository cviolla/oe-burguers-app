-- ============================================================================
-- OE BURGUERS — FASE 2 (PARTE C): RLS na tabela store_config
-- ============================================================================
-- Restringe a leitura publica (anon) apenas ao status publico da loja,
-- ocultando chaves internas como admin_session_<uuid>.
-- ============================================================================

ALTER TABLE public.store_config ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
    pol record;
BEGIN
    FOR pol IN
        SELECT schemaname, tablename, policyname
        FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'store_config'
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', pol.policyname, pol.schemaname, pol.tablename);
    END LOOP;
END;
$$;

-- App do Usuario (anon) le apenas o status publico de funcionamento da loja
CREATE POLICY "anon_read_public_store_status"
    ON public.store_config
    FOR SELECT
    TO anon
    USING (key IN ('store_status', 'manual_status'));

-- Painel Admin (authenticated) mantem acesso total (status e sessao de dispositivo)
CREATE POLICY "admin_full_access_store_config"
    ON public.store_config
    FOR ALL
    TO authenticated
    USING (true)
    WITH CHECK (true);

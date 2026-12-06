-- ============================================================================
-- OE BURGUERS — FASE 2 (PARTE B): Ativacao de RLS nas tabelas sensiveis
-- ============================================================================
-- ATENCAO: Execute esta PARTE B SOMENTE APOS:
--   1. Ter executado a PARTE A (20261205_01_secure_orders_rpcs.sql)
--   2. O deploy do novo frontend (App + Admin) ja estar online em producao
--   3. Ter validado que pedidos e historico funcionam normalmente via RPC
-- ============================================================================

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;

-- Remove politicas antigas permissivas para anon/public nas 3 tabelas sensiveis
DO $$
DECLARE
    pol record;
BEGIN
    FOR pol IN
        SELECT schemaname, tablename, policyname
        FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename IN ('orders', 'order_items', 'customers')
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', pol.policyname, pol.schemaname, pol.tablename);
    END LOOP;
END;
$$;

-- Painel Admin (usuarios autenticados via Supabase Auth) mantem acesso total
CREATE POLICY "admin_full_access_orders"
    ON public.orders
    FOR ALL
    TO authenticated
    USING (true)
    WITH CHECK (true);

CREATE POLICY "admin_full_access_order_items"
    ON public.order_items
    FOR ALL
    TO authenticated
    USING (true)
    WITH CHECK (true);

CREATE POLICY "admin_full_access_customers"
    ON public.customers
    FOR ALL
    TO authenticated
    USING (true)
    WITH CHECK (true);

-- Acesso anon direto bloqueado (o App do Usuario utiliza exclusivamente as RPCs da Parte A)

-- ============================================================================
-- OE BURGUERS — FASE 2 (PARTE A): RPCs Seguras (Zero Downtime)
-- ============================================================================
-- Execute esta PARTE A primeiro no SQL Editor do Supabase.
-- Ela cria as funcoes RPC sem bloquear o app atual que esta em producao.
-- Somente APOS o deploy do novo frontend e validacao, execute a PARTE B (RLS).
-- ============================================================================

-- 1) Criar pedido com validacao de precos de produtos, adicionais e entrega no servidor
CREATE OR REPLACE FUNCTION public.create_order(
    p_client_name text,
    p_client_phone text,
    p_payment_method text,
    p_delivery_address text,
    p_neighborhood text,
    p_observation text,
    p_is_pickup boolean,
    p_items jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_item jsonb;
    v_product record;
    v_qty integer;
    v_option_name text;
    v_option_price_cents integer;
    v_addons_cents integer;
    v_unit_price_cents integer;
    v_subtotal_cents integer := 0;
    v_delivery_fee_cents integer := 0;
    v_total_cents integer := 0;
    v_order_id uuid;
    v_short_id text;
    v_options_array text[];
    v_clean_phone text := trim(coalesce(p_client_phone, ''));
    v_clean_name text := coalesce(nullif(trim(p_client_name), ''), 'Cliente OE BURGUERS');
BEGIN
    IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
        RAISE EXCEPTION 'O pedido precisa conter pelo menos 1 item.';
    END IF;

    IF length(v_clean_phone) < 10 THEN
        RAISE EXCEPTION 'Telefone invalido.';
    END IF;

    -- Primeira passagem: validar itens e calcular subtotal no servidor
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
        v_qty := greatest(1, coalesce((v_item->>'quantity')::integer, 1));

        SELECT id, name, price, is_active
        INTO v_product
        FROM public.products
        WHERE id = (v_item->>'product_id')::uuid;

        IF NOT FOUND OR v_product.is_active = false THEN
            RAISE EXCEPTION 'Produto indisponivel ou nao encontrado: %', coalesce(v_item->>'product_id', 'desconhecido');
        END IF;

        v_addons_cents := 0;
        IF v_item ? 'options' AND jsonb_typeof(v_item->'options') = 'array' THEN
            FOR v_option_name IN SELECT jsonb_array_elements_text(v_item->'options')
            LOOP
                SELECT coalesce(price_delta_cents, 0)
                INTO v_option_price_cents
                FROM public.options
                WHERE lower(trim(name)) = lower(trim(v_option_name))
                  AND is_active = true
                LIMIT 1;

                IF FOUND THEN
                    v_addons_cents := v_addons_cents + v_option_price_cents;
                END IF;
            END LOOP;
        END IF;

        v_unit_price_cents := round(v_product.price::numeric * 100)::integer + v_addons_cents;
        v_subtotal_cents := v_subtotal_cents + (v_unit_price_cents * v_qty);
    END LOOP;

    -- Calcular taxa de entrega no servidor
    IF coalesce(p_is_pickup, false) THEN
        v_delivery_fee_cents := 0;
    ELSE
        SELECT fee_cents
        INTO v_delivery_fee_cents
        FROM public.delivery_fees
        WHERE lower(trim(neighborhood)) = lower(trim(coalesce(p_neighborhood, '')))
          AND is_active = true
        LIMIT 1;

        IF NOT FOUND THEN
            v_delivery_fee_cents := CASE WHEN v_subtotal_cents > 5000 THEN 0 ELSE 700 END;
        END IF;
    END IF;

    v_total_cents := v_subtotal_cents + v_delivery_fee_cents;

    -- Inserir pedido principal
    INSERT INTO public.orders (
        client_name,
        client_phone,
        total_cents,
        status,
        payment_method,
        delivery_address,
        neighborhood,
        observation,
        is_pickup
    )
    VALUES (
        v_clean_name,
        v_clean_phone,
        v_total_cents,
        'pendente',
        coalesce(nullif(trim(p_payment_method), ''), 'pix'),
        coalesce(p_delivery_address, ''),
        coalesce(p_neighborhood, ''),
        coalesce(p_observation, ''),
        coalesce(p_is_pickup, false)
    )
    RETURNING id, short_id INTO v_order_id, v_short_id;

    -- Inserir itens validados com seus adicionais
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
        v_qty := greatest(1, coalesce((v_item->>'quantity')::integer, 1));

        SELECT id, name, price
        INTO v_product
        FROM public.products
        WHERE id = (v_item->>'product_id')::uuid;

        v_addons_cents := 0;
        v_options_array := NULL;

        IF v_item ? 'options' AND jsonb_typeof(v_item->'options') = 'array' AND jsonb_array_length(v_item->'options') > 0 THEN
            SELECT array_agg(opt)
            INTO v_options_array
            FROM jsonb_array_elements_text(v_item->'options') AS opt
            WHERE trim(opt) <> '';

            IF v_options_array IS NOT NULL THEN
                FOREACH v_option_name IN ARRAY v_options_array
                LOOP
                    SELECT coalesce(price_delta_cents, 0)
                    INTO v_option_price_cents
                    FROM public.options
                    WHERE lower(trim(name)) = lower(trim(v_option_name))
                      AND is_active = true
                    LIMIT 1;

                    IF FOUND THEN
                        v_addons_cents := v_addons_cents + v_option_price_cents;
                    END IF;
                END LOOP;
            END IF;
        END IF;

        v_unit_price_cents := round(v_product.price::numeric * 100)::integer + v_addons_cents;

        INSERT INTO public.order_items (
            order_id,
            product_name,
            quantity,
            price_cents,
            options
        )
        VALUES (
            v_order_id,
            v_product.name,
            v_qty,
            v_unit_price_cents,
            v_options_array
        );
    END LOOP;

    -- Persistir/atualizar perfil basico do cliente
    INSERT INTO public.customers (phone, name)
    VALUES (v_clean_phone, v_clean_name)
    ON CONFLICT (phone) DO UPDATE
    SET name = EXCLUDED.name;

    RETURN jsonb_build_object(
        'id', v_order_id,
        'short_id', v_short_id,
        'subtotal_cents', v_subtotal_cents,
        'delivery_fee_cents', v_delivery_fee_cents,
        'total_cents', v_total_cents
    );
END;
$$;

-- 2) Consultar historico e dados do proprio cliente apenas pelo telefone exato
CREATE OR REPLACE FUNCTION public.get_orders_by_phone(p_phone text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_clean_phone text := trim(coalesce(p_phone, ''));
    v_customer_name text;
    v_orders jsonb;
BEGIN
    IF length(v_clean_phone) < 10 THEN
        RETURN jsonb_build_object('customer_name', NULL, 'orders', '[]'::jsonb);
    END IF;

    SELECT name
    INTO v_customer_name
    FROM public.customers
    WHERE phone = v_clean_phone
    LIMIT 1;

    SELECT coalesce(
        jsonb_agg(order_row ORDER BY created_at DESC),
        '[]'::jsonb
    )
    INTO v_orders
    FROM (
        SELECT
            o.created_at,
            to_jsonb(o) || jsonb_build_object(
                'order_items',
                coalesce(
                    (
                        SELECT jsonb_agg(to_jsonb(oi))
                        FROM public.order_items oi
                        WHERE oi.order_id = o.id
                    ),
                    '[]'::jsonb
                )
            ) AS order_row
        FROM public.orders o
        WHERE o.client_phone = v_clean_phone
        ORDER BY o.created_at DESC
        LIMIT 50
    ) sub;

    RETURN jsonb_build_object(
        'customer_name', v_customer_name,
        'orders', v_orders
    );
END;
$$;

-- 3) Atualizar nome do cliente em background sem expor tabela customers para anon
CREATE OR REPLACE FUNCTION public.upsert_customer_profile(p_phone text, p_name text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_clean_phone text := trim(coalesce(p_phone, ''));
    v_clean_name text := trim(coalesce(p_name, ''));
BEGIN
    IF length(v_clean_phone) < 10 OR length(v_clean_name) = 0 THEN
        RETURN;
    END IF;

    INSERT INTO public.customers (phone, name)
    VALUES (v_clean_phone, v_clean_name)
    ON CONFLICT (phone) DO UPDATE
    SET name = EXCLUDED.name;
END;
$$;

REVOKE ALL ON FUNCTION public.create_order(text, text, text, text, text, text, boolean, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_orders_by_phone(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.upsert_customer_profile(text, text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.create_order(text, text, text, text, text, text, boolean, jsonb) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_orders_by_phone(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_customer_profile(text, text) TO anon, authenticated;

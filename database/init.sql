CREATE TABLE IF NOT EXISTS public.users (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  email text NOT NULL UNIQUE,
  role text NOT NULL CHECK (role IN ('Admin', 'Manager', 'Warehouse Staff')),
  password_hash text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_unique
  ON public.users (lower(email));

CREATE TABLE IF NOT EXISTS public.products (
  id uuid PRIMARY KEY,
  name varchar(150) NOT NULL,
  sku varchar(64) NOT NULL,
  unit text NOT NULL,
  minimum_stock bigint NOT NULL CHECK (minimum_stock >= 0),
  target_stock bigint NOT NULL CHECK (target_stock >= 0),
  supplier_name varchar(150) NOT NULL,
  unit_cost numeric NOT NULL CHECK (unit_cost >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS products_sku_lower_unique
  ON public.products (lower(sku));

CREATE TABLE IF NOT EXISTS public.stock_movements (
  id uuid PRIMARY KEY,
  product_id uuid NOT NULL REFERENCES public.products (id),
  quantity bigint NOT NULL,
  movement_type text NOT NULL
    CHECK (movement_type IN ('IN', 'OUT', 'ADJUSTMENT')),
  user_id uuid NOT NULL,
  note varchar(500),
  timestamp timestamptz NOT NULL DEFAULT now(),
  CHECK (
    quantity <> 0
    AND (movement_type = 'ADJUSTMENT' OR quantity > 0)
  )
);

CREATE INDEX IF NOT EXISTS stock_movements_product_id_idx
  ON public.stock_movements (product_id);

CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY,
  product_id uuid NOT NULL REFERENCES public.products (id),
  quantity bigint NOT NULL CHECK (quantity > 0),
  received_quantity bigint NOT NULL DEFAULT 0 CHECK (received_quantity >= 0),
  unit_cost numeric NOT NULL CHECK (unit_cost >= 0),
  supplier_name varchar(150) NOT NULL,
  status text NOT NULL CHECK (status IN (
    'Pending', 'Approved', 'Ordered', 'Received',
    'Partially Received', 'Rejected', 'Cancelled'
  )),
  is_automatic boolean NOT NULL DEFAULT false,
  created_by uuid NOT NULL,
  approved_by uuid,
  rejection_note varchar(500),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  ordered_at timestamptz,
  received_at timestamptz
);

CREATE INDEX IF NOT EXISTS orders_product_id_idx
  ON public.orders (product_id);
CREATE INDEX IF NOT EXISTS orders_status_idx
  ON public.orders (status);

CREATE TABLE IF NOT EXISTS public.delivery_shortfalls (
  id uuid PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES public.orders (id),
  product_id uuid NOT NULL REFERENCES public.products (id),
  ordered_quantity bigint NOT NULL CHECK (ordered_quantity > 0),
  received_quantity bigint NOT NULL CHECK (received_quantity >= 0),
  shortfall_quantity bigint NOT NULL CHECK (shortfall_quantity >= 0),
  recorded_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS delivery_shortfalls_order_id_idx
  ON public.delivery_shortfalls (order_id);

CREATE TABLE IF NOT EXISTS public.audit_log (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  user_name text NOT NULL,
  role text NOT NULL CHECK (role IN ('Admin', 'Manager', 'Warehouse Staff')),
  action text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS audit_log_created_at_idx
  ON public.audit_log (created_at DESC, id DESC);

ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.audit_log FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.audit_log FROM authenticated';
  END IF;
END
$$;

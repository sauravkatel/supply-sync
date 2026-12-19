import type { ServerResponse } from "node:http";
import type { DashboardMetrics, StockMovement } from "@repo/api-contract";
import { isDatabaseConfigured, query } from "../../database.js";
import { sendJson } from "../auth/auth.js";

function isoTimestamp(value: unknown): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

function movementFromRow(row: Record<string, unknown>): StockMovement {
  return {
    id: String(row.id),
    product_id: String(row.product_id),
    product_name: String(row.product_name),
    product_sku: String(row.product_sku),
    quantity: Number(row.quantity),
    movement_type: String(row.movement_type) as StockMovement["movement_type"],
    user_id: String(row.user_id),
    user_name: String(row.user_name),
    note: row.note === null ? null : String(row.note),
    timestamp: isoTimestamp(row.timestamp),
  };
}

export async function handleGetDashboard(
  response: ServerResponse,
): Promise<void> {
  if (!isDatabaseConfigured()) {
    sendJson(response, 503, {
      code: "service_unavailable",
      message: "Dashboard service is temporarily unavailable.",
    });
    return;
  }

  try {
    const [metrics, recent, chart] = await Promise.all([
      query(
        `select
           (select count(*)::int
              from public.products p
              left join lateral (
                select coalesce(sum(
                  case
                    when movement_type = 'IN' then quantity
                    when movement_type = 'OUT' then -quantity
                    when movement_type = 'ADJUSTMENT' then quantity
                    else 0
                  end
                ), 0) as current_stock
                  from public.stock_movements
                 where product_id = p.id
              ) stock on true
             where stock.current_stock <= p.minimum_stock
           ) as low_stock_count,
           (select count(*)::int from public.orders where status = 'Pending')
             as pending_approval_count,
           (select count(*)::int from public.delivery_shortfalls)
             as delivery_shortfall_count,
           (select coalesce(sum(stock.current_stock * p.unit_cost), 0)
              from public.products p
              left join lateral (
                select coalesce(sum(
                  case
                    when movement_type = 'IN' then quantity
                    when movement_type = 'OUT' then -quantity
                    when movement_type = 'ADJUSTMENT' then quantity
                    else 0
                  end
                ), 0) as current_stock
                  from public.stock_movements
                 where product_id = p.id
              ) stock on true
           ) as total_inventory_value`,
      ),
      query(
        `select m.id, m.product_id, p.name as product_name, p.sku as product_sku,
                m.quantity, m.movement_type, m.user_id,
                coalesce(u.name, u.email, 'Unknown user') as user_name,
                m.note, m.timestamp
           from public.stock_movements m
           join public.products p on p.id = m.product_id
           left join public.users u on u.id::text = m.user_id::text
          order by m.timestamp desc, m.id
          limit 8`,
      ),
      query(
        `select days.day::date::text as date,
                coalesce(sum(m.quantity) filter (
                  where m.movement_type = 'IN'
                ), 0)::int as in_quantity,
                coalesce(sum(m.quantity) filter (
                  where m.movement_type = 'OUT'
                ), 0)::int as out_quantity
           from generate_series(
                  current_date - interval '13 days',
                  current_date,
                  interval '1 day'
                ) as days(day)
           left join public.stock_movements m
             on m.timestamp >= days.day
            and m.timestamp < days.day + interval '1 day'
          group by days.day
          order by days.day`,
      ),
    ]);

    const row = metrics.rows[0] as Record<string, unknown> | undefined;
    const dashboard: DashboardMetrics = {
      low_stock_count: Number(row?.low_stock_count ?? 0),
      pending_approval_count: Number(row?.pending_approval_count ?? 0),
      delivery_shortfall_count: Number(row?.delivery_shortfall_count ?? 0),
      total_inventory_value: Number(row?.total_inventory_value ?? 0),
      recent_movements: recent.rows.map((item) =>
        movementFromRow(item as Record<string, unknown>),
      ),
      movement_chart: chart.rows.map((item) => ({
        date: String(item.date).slice(0, 10),
        in_quantity: Number(item.in_quantity),
        out_quantity: Number(item.out_quantity),
      })),
    };
    sendJson(response, 200, dashboard);
  } catch (error) {
    console.error("Dashboard metrics lookup failed.", error);
    sendJson(response, 503, {
      code: "service_unavailable",
      message: "Dashboard service is temporarily unavailable.",
    });
  }
}

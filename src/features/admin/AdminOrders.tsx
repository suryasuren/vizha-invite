"use client";

import { useEffect, useRef, useState } from "react";
import type { OrderFilters, OrderPage } from "@/server/admin/orders";
import { useAdminTabIndicator } from "./useAdminTabIndicator";
import { AdminIcon } from "./AdminIcon";
import { adminAPI, errorMessage } from "./api";
import styles from "./AdminOrders.module.css";

type Order = OrderPage["orders"][number];
type Item = Order["items"][number];
const pageSize = 10;
const columns = [
  "Customer",
  "Order ID",
  "Invitation Time",
  "Invitation Code",
  "Paid Status",
  "Delivery Status",
  "Action",
];
const initial: OrderFilters = {
  page: 1,
  kind: "all",
  q: "",
  days: 0,
  status: "all",
  mode: "all",
};
const kinds = {
  all: "All",
  card: "E-invitations",
  video: "Video invites",
} as const;
const periods = [0, 7, 15, 30, 60, 90] as const;
const statuses = {
  all: "All statuses",
  created: "Created",
  pending: "Pending",
  paid: "Paid",
  failed: "Failed",
  refunded: "Refunded",
};
const delivery = {
  queued: "Queued",
  leased: "Preparing",
  sending: "Sending",
  accepted: "Unconfirmed",
  delivered: "Delivered",
  delayed: "Delayed",
  bounced: "Not delivered",
  failed: "Not delivered",
  suppressed: "Not delivered",
  uncertain: "Unconfirmed",
  dead: "Delivery failed",
  cancelled: "Cancelled",
};
const date = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});
const rupees = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
});
const money = (amount: number) => rupees.format(amount / 100);
const when = (time: string) => date.format(new Date(time));
const typeName = (item: Item) =>
  item.kind === "video"
    ? "Video invite"
    : item.kind === "card"
      ? "E-invitation"
      : "Invitation";

function progress(item: Item, order: Order) {
  if (item.delivery === "queued" && item.attempts) return "Retry queued";
  if (item.delivery) return delivery[item.delivery];
  if (order.status === "paid") return "Not sent";
  if (order.status === "pending" || order.status === "created")
    return "Awaiting payment";
  return "Not started";
}

const deliveryNotes: Partial<Record<NonNullable<Item["delivery"]>, string>> = {
  accepted: "Sent to the email service. Delivery has not been confirmed.",
  delivered:
    "The recipient’s mail server accepted the email. Inbox placement and reading are unknown.",
  delayed:
    "The recipient’s mail server has not accepted the email yet. The email service will retry.",
  bounced: "The recipient’s mail server rejected the email.",
  failed: "The email service could not send this invitation.",
  suppressed: "The email service blocked delivery to this address.",
  uncertain:
    "The send attempt could not be confirmed. Check the email service before resending.",
};
const deliveryAlert = (state: string) =>
  ["Not delivered", "Delivery failed", "Not sent"].includes(state);

function summary(order: Order) {
  if (!order.items.length) return "No items";
  const states = order.items.map((item) => progress(item, order));
  if (states.every((state) => state === states[0])) return states[0];
  const delivered = states.filter((state) => state === "Delivered").length;
  if (delivered) return delivered + " of " + states.length + " delivered";
  return (
    states.find(deliveryAlert) ||
    (states.includes("Delayed") ? "Delayed" : "In progress")
  );
}

function PaymentStatus({ order }: { order: Order }) {
  const partial = order.refunded > 0 && order.refunded < order.captured;
  return (
    <span
      className={styles.badge}
      data-state={partial ? "partial" : order.status}
    >
      {partial ? "Part refunded" : statuses[order.status]}
    </span>
  );
}

function DeliveryStatus({ state }: { state: string }) {
  return (
    <span
      className={styles.delivery}
      data-alert={deliveryAlert(state)}
      data-delivered={state === "Delivered"}
    >
      {state}
    </span>
  );
}

function LoadingRows({ count }: { count: number }) {
  return Array.from({ length: count }, (_, index) => (
    <tr className={styles.row} aria-hidden="true" key={index}>
      {columns.map((title) => (
        <td key={title}>
          <span className={`vz-skeleton-block ${styles.placeholder}`} />
        </td>
      ))}
    </tr>
  ));
}

function OrderRow({
  order,
  onView,
}: {
  order: Order;
  onView: (order: Order) => void;
}) {
  const codes = order.items.map((item) => item.code || "—");
  const customer = order.name || order.email || "Customer";
  return (
    <tr className={styles.row}>
      <td title={customer}>
        <strong>{customer}</strong>
      </td>
      <td title={order.orderId}>{order.orderId}</td>
      <td>
        <time dateTime={order.createdAt}>{when(order.createdAt)}</time>
      </td>
      <td title={codes.join(", ")}>
        <span className={styles.codes}>
          <span>{codes[0] || "—"}</span>
          {codes.length > 1 && (
            <span className={styles.extra}>+{codes.length - 1}</span>
          )}
        </span>
      </td>
      <td>
        <PaymentStatus order={order} />
      </td>
      <td>
        <DeliveryStatus state={summary(order)} />
      </td>
      <td>
        <button
          type="button"
          className={styles.view}
          aria-haspopup="dialog"
          aria-label={`View details for ${order.orderId}`}
          onClick={() => onView(order)}
        >
          View details
        </button>
      </td>
    </tr>
  );
}

const languageNames: Record<string, string> = {
  en: "English",
  ta: "Tamil",
  te: "Telugu",
  hi: "Hindi",
  ml: "Malayalam",
  kn: "Kannada",
};

function InvitationDelivery({ item, order }: { item: Item; order: Order }) {
  const language =
    item.language &&
    (languageNames[item.language] || item.language.toUpperCase());
  const state = progress(item, order);
  const needsHelp = deliveryAlert(state);
  return (
    <li className={styles.item}>
      <div>
        <strong>{item.name}</strong>
        <p>
          {typeName(item)}
          {language && " · " + language}
        </p>
      </div>
      <span
        className={styles.badge}
        data-state={
          needsHelp
            ? "failed"
            : item.delivery === "delivered"
              ? "paid"
              : item.delivery === "cancelled"
                ? "cancelled"
                : "pending"
        }
      >
        {state === "Retry queued"
          ? "Will try again"
          : state === "Queued"
            ? "Waiting to send"
            : state}
      </span>
    </li>
  );
}

function PaymentSummary({ order }: { order: Order }) {
  const paid = order.status === "paid" || order.captured > 0;
  const refunded = order.refunded > 0;
  const fullRefund = refunded && order.refunded === order.captured;
  const label = fullRefund
    ? "Refunded in full"
    : refunded
      ? "Paid after refund"
      : paid
        ? "Amount paid"
        : "Order total";
  const value = fullRefund
    ? order.refunded
    : paid
      ? order.captured - order.refunded
      : order.amount;
  return (
    <section className={styles.payment}>
      <div>
        <h3>{label}</h3>
        {!paid && (
          <p>
            {order.status === "failed" ? "Payment failed" : "Awaiting payment"}
          </p>
        )}
        {refunded && !fullRefund && <p>{money(order.refunded)} refunded</p>}
        {order.mode === "test" && <p>No real charge</p>}
      </div>
      <strong>{money(value)}</strong>
    </section>
  );
}

function MoreDetails({ order }: { order: Order }) {
  return (
    <details className={styles.more}>
      <summary>
        More details <AdminIcon name="chevron" />
      </summary>
      <section>
        <h3>Payment breakdown</h3>
        <dl>
          <div>
            <dt>Subtotal</dt>
            <dd>{money(order.subtotal)}</dd>
          </div>
          {order.discount > 0 && (
            <div>
              <dt>Discount</dt>
              <dd>−{money(order.discount)}</dd>
            </div>
          )}
          <div>
            <dt>GST</dt>
            <dd>{money(order.tax)}</dd>
          </div>
          <div>
            <dt>Order total</dt>
            <dd>{money(order.amount)}</dd>
          </div>
          {(order.refunded > 0 || order.captured !== order.amount) && (
            <>
              <div>
                <dt>Paid</dt>
                <dd>{money(order.captured)}</dd>
              </div>
              {order.refunded > 0 && (
                <>
                  <div>
                    <dt>Refunded</dt>
                    <dd>−{money(order.refunded)}</dd>
                  </div>
                  <div>
                    <dt>Net paid</dt>
                    <dd>{money(order.captured - order.refunded)}</dd>
                  </div>
                </>
              )}
            </>
          )}
        </dl>
      </section>
      <section>
        <h3>Order information</h3>
        <dl>
          {order.phone && (
            <div>
              <dt>Phone</dt>
              <dd>{order.phone}</dd>
            </div>
          )}
          <div>
            <dt>Order ID</dt>
            <dd>{order.orderId}</dd>
          </div>
          <div>
            <dt>Payment</dt>
            <dd>
              <PaymentStatus order={order} />
            </dd>
          </div>
          {order.method && (
            <div>
              <dt>Method</dt>
              <dd>{order.method.toUpperCase()}</dd>
            </div>
          )}
          {order.paidAt && (
            <div>
              <dt>Paid on</dt>
              <dd>
                <time dateTime={order.paidAt}>{when(order.paidAt)} IST</time>
              </dd>
            </div>
          )}
          {order.paymentId && (
            <div>
              <dt>Payment ID</dt>
              <dd>{order.paymentId}</dd>
            </div>
          )}
          <div>
            <dt>Receipt</dt>
            <dd>{order.receipt}</dd>
          </div>
        </dl>
      </section>
      {order.items.length > 0 && (
        <section>
          <h3>Delivery details</h3>
          {order.items.map((item, index) => (
            <dl key={index}>
              {order.items.length > 1 && (
                <div>
                  <dt>Invitation</dt>
                  <dd>{item.name}</dd>
                </div>
              )}
              {item.code && (
                <div>
                  <dt>Code</dt>
                  <dd>{item.code}</dd>
                </div>
              )}
              <div>
                <dt>Status</dt>
                <dd>{progress(item, order)}</dd>
              </div>
              {item.updated && (
                <div>
                  <dt>
                    {item.delivery === "delivered"
                      ? "Delivered on"
                      : "Last update"}
                  </dt>
                  <dd>
                    <time dateTime={item.updated}>
                      {when(item.updated)} IST
                    </time>
                  </dd>
                </div>
              )}
              {item.delivery && deliveryNotes[item.delivery] && (
                <div>
                  <dt>Confirmation</dt>
                  <dd>{deliveryNotes[item.delivery]}</dd>
                </div>
              )}
              {item.attempts !== null && (
                <div>
                  <dt>Attempts</dt>
                  <dd>{item.attempts}</dd>
                </div>
              )}
              {item.failure && (
                <div>
                  <dt>Last issue</dt>
                  <dd>{item.failure.replaceAll("_", " ").toLowerCase()}</dd>
                </div>
              )}
            </dl>
          ))}
        </section>
      )}
    </details>
  );
}

function OrderInformation({ order }: { order: Order }) {
  return (
    <>
      <section>
        <h3>Customer</h3>
        <strong>{order.name || order.email || order.phone || "Unknown"}</strong>
        {order.name && order.email && <p>{order.email}</p>}
      </section>
      <section>
        <h3>
          {order.items.length > 1 ? "Invitations" : "Invitation"} and delivery
        </h3>
        {order.items.length === 0 ? (
          <p>No invitations recorded.</p>
        ) : (
          <ul>
            {order.items.map((item, index) => (
              <InvitationDelivery key={index} item={item} order={order} />
            ))}
          </ul>
        )}
      </section>
      <PaymentSummary order={order} />
      <MoreDetails order={order} />
    </>
  );
}

function OrderDetails({
  order,
  onClose,
}: {
  order: Order;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current!;
    const trigger = document.activeElement as HTMLElement | null;
    node.showModal();
    return () => {
      node.close();
      trigger?.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      className={`admin-dialog ${styles.dialog}`}
      aria-labelledby="order-details-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <header>
        <div>
          <div className={styles.title}>
            <h2 id="order-details-title">Order details</h2>
            {order.mode === "test" && (
              <span className={styles.test}>Test order</span>
            )}
          </div>
          <p>
            Placed{" "}
            <time dateTime={order.createdAt}>{when(order.createdAt)} IST</time>
          </p>
        </div>
        <button
          type="button"
          aria-label="Close order details"
          className="admin-icon-button"
          onClick={onClose}
        >
          <AdminIcon name="close" />
        </button>
      </header>
      <div
        className={`admin-dialog-body ${styles.body}`}
        role="region"
        tabIndex={0}
        aria-label="Order information"
      >
        <OrderInformation order={order} />
      </div>
    </dialog>
  );
}

export function AdminOrders() {
  const [filters, setFilters] = useState(initial);
  const tabBar = useAdminTabIndicator(filters.kind);
  const [selected, setSelected] = useState<Order | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [result, setResult] = useState<{
    filters: OrderFilters;
    data?: OrderPage;
    error?: string;
  }>();
  const loading = result?.filters !== filters;
  const data = loading ? undefined : result?.data;
  const error = loading ? undefined : result?.error;
  // Each set of counts excludes its own filter. Reuse only matching totals
  // so a known short page gets exactly as many placeholders as orders.
  const previous = result?.filters;
  const matching =
    previous &&
    (!loading || result.data?.orders.length) &&
    previous.q === filters.q &&
    previous.status === filters.status &&
    previous.mode === filters.mode
      ? result.data
      : undefined;
  const counts = previous?.days === filters.days ? matching?.counts : undefined;
  const periodCounts =
    previous?.kind === filters.kind ? matching?.periods : undefined;
  const total = counts?.[filters.kind] ?? periodCounts?.[filters.days] ?? 0;
  const pages = Math.ceil(total / pageSize);
  const offset = (filters.page - 1) * pageSize;
  const rowCount =
    total > offset ? Math.min(pageSize, total - offset) : pageSize;
  const filtered = !!(
    filters.q ||
    filters.days ||
    filters.mode !== "all" ||
    filters.kind !== "all" ||
    filters.status !== "all"
  );
  const change = (patch: Partial<OrderFilters>) =>
    setFilters((current) => {
      const next = { ...current, page: 1, ...patch };
      return (Object.keys(next) as (keyof OrderFilters)[]).every(
        (key) => next[key] === current[key],
      )
        ? current
        : next;
    });
  const refresh = () => setFilters((current) => ({ ...current }));
  const goToPage = (page: number) => {
    panel.current?.focus({ preventScroll: true });
    panel.current?.scrollIntoView({ block: "start" });
    change({ page });
  };
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(
      async () => {
        try {
          const response = await adminAPI<OrderPage>(
            "/api/admin/orders/",
            "POST",
            filters,
            signal,
          );
          if (signal.aborted) return;
          // Only the provider order ID identifies a purchase. A customer may
          // order the same design multiple times.
          const unique = new Map(
            response.orders.map((order) => [order.orderId, order]),
          );
          setResult({
            filters,
            data: { ...response, orders: Array.from(unique.values()) },
          });
        } catch (e) {
          if (!signal.aborted) setResult({ filters, error: errorMessage(e) });
        }
      },
      filters.q ? 300 : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [filters]);

  return (
    <main className="admin-canvas">
      <header className={`admin-page-header ${styles.heading}`}>
        <div>
          <h1>Orders</h1>
          <p>Payments and invitation delivery · Times in IST</p>
        </div>
        <div className={styles.actions}>
          {filtered && (
            <button
              className={styles.clear}
              onClick={() => setFilters({ ...initial })}
            >
              Clear filters
            </button>
          )}
          <button
            className="admin-refresh"
            aria-label="Refresh orders"
            title="Refresh orders"
            onClick={refresh}
            disabled={loading}
          >
            <AdminIcon name="refresh" />
          </button>
        </div>
      </header>
      <div ref={tabBar} className={styles.bar}>
        <div
          className="admin-status-tabs"
          role="group"
          aria-label="Invitation type"
        >
          {(Object.keys(kinds) as OrderFilters["kind"][]).map((kind) => (
            <button
              key={kind}
              aria-pressed={filters.kind === kind}
              onClick={() => change({ kind })}
            >
              {kinds[kind]}{" "}
              <span className="admin-tab-count">{counts?.[kind] ?? "–"}</span>
            </button>
          ))}
        </div>
        <div className={`admin-toolbar ${styles.controls}`}>
          <label className="admin-search">
            <span className="admin-sr-only">Search orders</span>
            <AdminIcon name="search" />
            <input
              type="search"
              placeholder="Search customer, ID or design"
              maxLength={100}
              autoComplete="off"
              value={filters.q}
              onChange={(e) => change({ q: e.target.value })}
            />
          </label>
          <label className="admin-filter">
            <span className="admin-sr-only">Order date</span>
            <select
              value={filters.days}
              onChange={(e) =>
                change({ days: Number(e.target.value) as OrderFilters["days"] })
              }
            >
              {periods.map((days) => (
                <option value={days} key={days}>
                  {days ? `Last ${days} days` : "All time"}
                  {periodCounts ? ` (${periodCounts[days]})` : ""}
                </option>
              ))}
            </select>
            <AdminIcon name="chevron" />
          </label>
          <label className="admin-filter">
            <span className="admin-sr-only">Payment status</span>
            <select
              value={filters.status}
              onChange={(e) =>
                change({ status: e.target.value as OrderFilters["status"] })
              }
            >
              {Object.entries(statuses).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <AdminIcon name="chevron" />
          </label>
          <label className="admin-filter">
            <span className="admin-sr-only">Payment mode</span>
            <select
              value={filters.mode}
              onChange={(e) =>
                change({ mode: e.target.value as OrderFilters["mode"] })
              }
            >
              <option value="all">All modes</option>
              <option value="live">Live</option>
              <option value="test">Test</option>
            </select>
            <AdminIcon name="chevron" />
          </label>
        </div>
      </div>
      <span role="status" className="admin-sr-only">
        {loading ? "Loading orders…" : ""}
      </span>
      <div
        ref={panel}
        tabIndex={-1}
        className={styles.panel}
        aria-busy={loading}
        aria-label="Order results"
        role="region"
      >
        {error && (
          <div role="alert" className={styles.message}>
            {error}{" "}
            <button className="admin-secondary" onClick={refresh}>
              Try again
            </button>
          </div>
        )}
        {loading || data?.orders.length ? (
          <>
            <div
              className={styles.scroll}
              role="region"
              aria-label="Orders table"
              tabIndex={0}
            >
              <table className={styles.table}>
                <caption className="admin-sr-only">
                  Customer orders, newest first.
                </caption>
                <thead>
                  <tr>
                    {columns.map((title) => (
                      <th key={title} scope="col">
                        {title}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data ? (
                    data.orders.map((order) => (
                      <OrderRow
                        key={order.orderId}
                        order={order}
                        onView={setSelected}
                      />
                    ))
                  ) : (
                    <LoadingRows count={rowCount} />
                  )}
                </tbody>
              </table>
            </div>
            <div className={styles.footer}>
              {data ? (
                <span role="status">
                  {offset + 1}–{offset + data.orders.length} of {total}{" "}
                  {total === 1 ? "order" : "orders"}
                </span>
              ) : (
                <span aria-hidden="true" className={styles.range}>
                  <span className="vz-skeleton-block" />
                </span>
              )}
              <nav aria-label="Order pages">
                <button
                  disabled={loading || filters.page === 1}
                  onClick={() => goToPage(filters.page - 1)}
                >
                  Previous
                </button>
                <span>
                  Page {filters.page} of {pages || "–"}
                </span>
                <button
                  disabled={loading || filters.page >= pages}
                  onClick={() => goToPage(filters.page + 1)}
                >
                  Next
                </button>
              </nav>
            </div>
          </>
        ) : (
          data && (
            <div className={styles.message} role="status">
              {total
                ? "This page is no longer available."
                : filtered
                  ? "No orders match your filters."
                  : "No orders yet."}
              {total > 0 && (
                <button
                  className="admin-secondary"
                  onClick={() => change({ page: 1 })}
                >
                  First page
                </button>
              )}
            </div>
          )
        )}
      </div>
      {selected && (
        <OrderDetails order={selected} onClose={() => setSelected(null)} />
      )}
    </main>
  );
}

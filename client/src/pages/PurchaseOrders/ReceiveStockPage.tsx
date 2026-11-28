import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../../api/client';
import { purchaseOrdersApi } from '../../api/purchaseOrders';
import { Modal } from '../../components/Modal';
import { PageHeader } from '../../components/PageHeader';
import { Panel, PanelGrid } from '../../components/Panel';
import { toneFor } from '../../components/statusTone';
import { useSettings } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { formatDate, formatMoney } from '../../lib/format';

function isoToday(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/**
 * S18 — goods receipt.
 *
 * Each line's "receiving now" is pre-filled with what is still outstanding, so
 * a full delivery is one click. Over-receipt is blocked inline (BR9) and the
 * confirmation spells out the per-product balance change and whether the order
 * will close.
 */
export function ReceiveStockPage() {
  const { id } = useParams<{ id: string }>();
  const orderId = Number(id);
  const navigate = useNavigate();
  const toast = useToast();
  const settings = useSettings();
  const queryClient = useQueryClient();

  const [quantities, setQuantities] = useState<Record<number, string>>({});
  const [reference, setReference] = useState('');
  const [receivedDate, setReceivedDate] = useState(isoToday());
  const [referenceError, setReferenceError] = useState<string | undefined>();
  const [confirming, setConfirming] = useState(false);

  const orderQuery = useQuery({
    queryKey: ['purchase-orders', orderId],
    queryFn: () => purchaseOrdersApi.get(orderId),
  });
  const order = orderQuery.data;

  /**
   * Stock is only ever received against an order that is approved, shipped or
   * already part-received. The detail screen hides the button for anything
   * else, but this page is reachable by its own URL, so it has to make the
   * same decision itself — otherwise a cancelled or rejected order would show
   * a working receiving form that the server then refuses.
   */
  const canReceive =
    !!order && ['approved', 'shipped', 'partially_received'].includes(order.status);

  // Pre-fill with the outstanding quantity once the order arrives.
  useEffect(() => {
    if (!order) return;
    setQuantities(
      Object.fromEntries(order.items.map((item) => [item.id, String(item.outstanding)]))
    );
  }, [order]);

  const lines = (order?.items ?? []).map((item) => {
    const raw = quantities[item.id] ?? '0';
    const value = Number.parseInt(raw, 10);
    const quantity = Number.isNaN(value) ? 0 : value;
    const error =
      quantity > item.outstanding
        ? `Cannot exceed the outstanding ${item.outstanding} (BR9).`
        : quantity < 0
          ? 'Must be 0 or more.'
          : undefined;
    return { item, raw, quantity, error };
  });

  const hasErrors = lines.some((line) => line.error);
  const active = lines.filter((line) => line.quantity > 0);
  const willBeFull = lines.every(
    (line) => line.item.received_quantity + line.quantity >= line.item.quantity
  );

  const receive = useMutation({
    mutationFn: () =>
      purchaseOrdersApi.receive(orderId, {
        reference,
        received_date: receivedDate,
        lines: active.map((line) => ({ item_id: line.item.id, quantity: line.quantity })),
      }),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
      void queryClient.invalidateQueries({ queryKey: ['products'] });
      setConfirming(false);
      toast.success(
        `Stock received against ${result.order.po_number}. ${
          result.fully_received ? 'Order fully received.' : 'Order is partially received.'
        }`
      );
      navigate(`/purchase-orders/${orderId}`);
    },
    onError: (error) => {
      setConfirming(false);
      toast.error(error instanceof ApiError ? error.message : 'Could not receive this delivery.');
    },
  });

  function attemptReceive() {
    if (hasErrors) {
      toast.error('Fix the highlighted quantities first.');
      return;
    }
    if (!reference.trim()) {
      setReferenceError('A delivery reference is required');
      toast.error('A delivery reference is required.');
      return;
    }
    if (active.length === 0) {
      toast.error('Nothing to receive — enter at least one quantity.');
      return;
    }
    setConfirming(true);
  }

  return (
    <>
      <PageHeader
        title={`Receive stock · ${order?.po_number ?? ''}`}
        subtitle={
          order
            ? `${order.supplier_name} · quantities pre-filled with what is still outstanding.`
            : undefined
        }
        back={{ label: 'the order', to: `/purchase-orders/${orderId}` }}
      />

      {order && !canReceive && (
        <div className="card card--pad empty" role="alert">
          <span className="empty__glyph" aria-hidden="true">
            —
          </span>
          <span className="empty__title">
            {order.po_number} cannot be received
          </span>
          <span className="empty__text">
            This order is {toneFor(order.status).label.toLowerCase()}. Stock can only be received
            against an order that has been approved, shipped, or already partly received.
          </span>
          <div className="btn-group" style={{ marginTop: 'var(--s-2)' }}>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => navigate(`/purchase-orders/${orderId}`)}
            >
              Back to the order
            </button>
          </div>
        </div>
      )}

      {order && canReceive && (
        <PanelGrid>
          <Panel
            title="Order summary"
            rows={[
              { label: 'Supplier', value: order.supplier_name },
              { label: 'Expected date', value: formatDate(order.expected_date) },
              { label: 'Lines', value: String(order.line_count) },
              {
                label: 'Order total',
                value: formatMoney(order.total_amount, settings.currency_symbol),
              },
            ]}
          />
        </PanelGrid>
      )}

      <div className="table-card" hidden={!canReceive}>
        <div className="table-card__toolbar">
          <span className="card-title">Receiving lines</span>
        </div>
        <div className="table-card__scroll">
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th style={{ textAlign: 'right' }}>Ordered</th>
                <th style={{ textAlign: 'right' }}>Received</th>
                <th style={{ textAlign: 'right' }}>Outstanding</th>
                <th style={{ textAlign: 'right', width: 170 }}>Receiving now</th>
              </tr>
            </thead>
            <tbody>
              {lines.map(({ item, raw, error }) => (
                <tr key={item.id}>
                  <td>
                    <div className="cell">
                      <span style={{ fontWeight: 500 }}>{item.product_name}</span>
                      <span className="cell__sub mono">{item.sku}</span>
                    </div>
                  </td>
                  <td className="num">{item.quantity}</td>
                  <td className="num muted">{item.received_quantity}</td>
                  <td className="num">
                    <strong>{item.outstanding}</strong>
                  </td>
                  <td>
                    <input
                      className={`input input--num${error ? ' input--error' : ''}`}
                      value={raw}
                      aria-label={`Receiving now for ${item.product_name}`}
                      onChange={(event) =>
                        setQuantities((current) => ({ ...current, [item.id]: event.target.value }))
                      }
                    />
                    {error && <span className="field__error">{error}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card card--pad receive-footer" hidden={!canReceive}>
        <label className="field">
          <span className="field__label">
            Delivery reference <span className="field__required">*</span>
          </span>
          <input
            className={`input${referenceError ? ' input--error' : ''}`}
            value={reference}
            placeholder="e.g. DN-8842"
            onChange={(event) => {
              setReference(event.target.value);
              setReferenceError(undefined);
            }}
          />
          {referenceError && <span className="field__error">{referenceError}</span>}
        </label>

        <label className="field">
          <span className="field__label">Received date</span>
          <input
            type="date"
            className="input"
            value={receivedDate}
            onChange={(event) => setReceivedDate(event.target.value)}
          />
        </label>

        <div className="btn-group" style={{ justifyContent: 'flex-end', alignSelf: 'end' }}>
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => navigate(`/purchase-orders/${orderId}`)}
            disabled={receive.isPending}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn--primary"
            onClick={attemptReceive}
            disabled={receive.isPending || hasErrors}
          >
            {receive.isPending ? 'Receiving…' : 'Receive stock'}
          </button>
        </div>
      </div>

      {confirming && order && (
        <Modal
          title="Confirm receipt"
          body={`One transaction: stock balances increase, a po_receipt movement is written per line, and the order moves to ${
            willBeFull ? 'received' : 'partially received'
          }.`}
          confirmLabel={`Receive ${active.length} line${active.length === 1 ? '' : 's'}`}
          busy={receive.isPending}
          summary={active.map((line) => ({
            label: line.item.product_name,
            value: `+${line.quantity} ${line.item.unit}`,
          }))}
          onCancel={() => setConfirming(false)}
          onConfirm={() => receive.mutate()}
        />
      )}
    </>
  );
}

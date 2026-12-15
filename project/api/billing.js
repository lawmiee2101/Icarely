const { withTransaction } = require('./_lib/db');
const { requireAuth, logActivity } = require('./_lib/auth');

function createHttpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

const VALID_PAYMENT_METHODS = ['cash', 'GCash', 'card'];

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  // Only receptionists and admins can issue bills and deduct clinic inventory
  const user = requireAuth(req, res, ['receptionist', 'admin']);
  if (!user) return;

  const body = req.body || {};
  const appointmentId = Number(body.appointment_id);
  const discount = Number(body.discount || 0);
  const items = Array.isArray(body.items) ? body.items : [];
  const payment = body.payment || null;
  const lowStockThreshold = Number(process.env.LOW_STOCK_THRESHOLD || 10);

  if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
    res.status(400).json({ error: 'A valid appointment_id is required.' });
    return;
  }
  if (!Number.isFinite(discount) || discount < 0) {
    res.status(400).json({ error: 'Discount must be a non-negative number.' });
    return;
  }
  if (!items.length) {
    res.status(400).json({ error: 'At least one bill item (service or inventory item) is required.' });
    return;
  }

  try {
    const result = await withTransaction(async (conn) => {
      // 1. Verify appointment exists and does not already have a bill
      const [appts] = await conn.execute(
        'SELECT appointment_id FROM APPOINTMENT_TABLE WHERE appointment_id = ? FOR UPDATE',
        [appointmentId]
      );
      if (!appts.length) {
        throw createHttpError(404, 'Appointment not found.');
      }

      const [existingBill] = await conn.execute(
        'SELECT bill_id FROM BILLING_TABLE WHERE appointment_id = ? LIMIT 1',
        [appointmentId]
      );
      if (existingBill.length) {
        throw createHttpError(409, 'A bill has already been issued for this appointment.');
      }

      // 2. Validate and snapshot prices for every line item (historical price protection)
      const resolvedItems = [];
      let subtotal = 0;

      for (const raw of items) {
        const serviceId = raw.service_id ? Number(raw.service_id) : null;
        const itemId = raw.item_id ? Number(raw.item_id) : null;
        const quantity = Number(raw.quantity);

        // Strict XOR: must be either a service OR an inventory item, never both or neither
        if (Boolean(serviceId) === Boolean(itemId)) {
          throw createHttpError(400, 'Each bill item must specify either service_id or item_id (not both).');
        }
        if (!Number.isInteger(quantity) || quantity <= 0) {
          throw createHttpError(400, 'Each bill item quantity must be a positive integer.');
        }

        if (serviceId) {
          const [svcRows] = await conn.execute(
            'SELECT service_id, service_name, price, is_active FROM SERVICE_TABLE WHERE service_id = ?',
            [serviceId]
          );
          if (!svcRows.length || !svcRows[0].is_active) {
            throw createHttpError(404, `Service #${serviceId} is unavailable.`);
          }
          const unitPrice = Number(svcRows[0].price);
          const lineSubtotal = Number((unitPrice * quantity).toFixed(2));
          subtotal += lineSubtotal;
          resolvedItems.push({
            service_id: serviceId,
            item_id: null,
            description: svcRows[0].service_name,
            quantity,
            unit_price: unitPrice,
            subtotal: lineSubtotal,
          });
        } else {
          // Lock inventory row FOR UPDATE so concurrent checkouts cannot oversell stock (fixes T30)
          const [invRows] = await conn.execute(
            'SELECT item_id, item_name, qty_on_hand, unit_cost FROM INVENTORY_ITEM_TABLE WHERE item_id = ? FOR UPDATE',
            [itemId]
          );
          if (!invRows.length) {
            throw createHttpError(404, `Inventory item #${itemId} not found.`);
          }
          const inv = invRows[0];
          const currentQty = Number(inv.qty_on_hand);
          if (currentQty < quantity) {
            throw createHttpError(409, `Insufficient stock for ${inv.item_name} (${currentQty} available).`);
          }
          const unitPrice = raw.unit_price !== undefined ? Number(raw.unit_price) : Number(inv.unit_cost);
          if (!Number.isFinite(unitPrice) || unitPrice < 0) {
            throw createHttpError(400, `Invalid unit price for ${inv.item_name}.`);
          }
          const lineSubtotal = Number((unitPrice * quantity).toFixed(2));
          subtotal += lineSubtotal;
          resolvedItems.push({
            service_id: null,
            item_id: itemId,
            description: inv.item_name,
            quantity,
            unit_price: unitPrice,
            subtotal: lineSubtotal,
            new_qty_on_hand: currentQty - quantity,
          });
        }
      }

      subtotal = Number(subtotal.toFixed(2));
      const totalAmount = Number(Math.max(0, subtotal - discount).toFixed(2));

      // Determine payment & initial bill status
      let amountPaid = 0;
      if (payment) {
        amountPaid = Number(payment.amount_paid);
        if (!Number.isFinite(amountPaid) || amountPaid <= 0) {
          throw createHttpError(400, 'Payment amount_paid must be greater than zero.');
        }
        if (!VALID_PAYMENT_METHODS.includes(payment.payment_method)) {
          throw createHttpError(400, 'Invalid payment_method (must be cash, GCash, or card).');
        }
        if (['GCash', 'card'].includes(payment.payment_method) && !String(payment.reference_no || '').trim()) {
          throw createHttpError(400, `A reference_no is required for ${payment.payment_method} payments.`);
        }
      }

      let billStatus = 'unpaid';
      if (amountPaid >= totalAmount && totalAmount > 0) {
        billStatus = 'paid';
      } else if (amountPaid > 0) {
        billStatus = 'partial';
      } else if (totalAmount === 0) {
        billStatus = 'paid';
      }

      // 3. Insert BILLING_TABLE
      const [insertedBill] = await conn.execute(
        `INSERT INTO BILLING_TABLE (appointment_id, subtotal, discount, total_amount, bill_status)
         VALUES (?, ?, ?, ?, ?)`,
        [appointmentId, subtotal, discount, totalAmount, billStatus]
      );
      const billId = Number(insertedBill.insertId);

      // 4. Insert BILL_ITEM_TABLE + atomic stock-out & low-stock alerts
      const lowStockAlerts = [];
      let adminUserIds = null;

      for (const line of resolvedItems) {
        const [insertedItem] = await conn.execute(
          `INSERT INTO BILL_ITEM_TABLE (bill_id, service_id, item_id, description, quantity, unit_price, subtotal)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [billId, line.service_id, line.item_id, line.description, line.quantity, line.unit_price, line.subtotal]
        );
        const billItemId = Number(insertedItem.insertId);

        if (line.item_id) {
          await conn.execute(
            `INSERT INTO STOCK_TRANSACTION_TABLE (item_id, bill_item_id, recorded_by, txn_type, quantity, remarks)
             VALUES (?, ?, ?, 'stock-out', ?, ?)`,
            [line.item_id, billItemId, user.user_id, -line.quantity, `Billed on invoice #${billId}`]
          );

          await conn.execute(
            'UPDATE INVENTORY_ITEM_TABLE SET qty_on_hand = qty_on_hand - ? WHERE item_id = ?',
            [line.quantity, line.item_id]
          );

          if (line.new_qty_on_hand <= lowStockThreshold) {
            lowStockAlerts.push({ item_id: line.item_id, item_name: line.description, qty_on_hand: line.new_qty_on_hand });
            if (adminUserIds === null) {
              const [admins] = await conn.execute(
                `SELECT user_id FROM USER_TABLE WHERE role = 'admin' AND account_status = 'active'`
              );
              adminUserIds = admins.map((a) => Number(a.user_id));
            }
            for (const adminId of adminUserIds) {
              await conn.execute(
                `INSERT INTO NOTIFICATION_TABLE (user_id, title, message, channel)
                 VALUES (?, 'Low Stock Alert', ?, 'in-app')`,
                [adminId, `${line.description} is low on stock (${line.new_qty_on_hand} remaining).`]
              );
            }
          }
        }
      }

      // 5. Optional payment record
      let paymentId = null;
      if (payment) {
        const [insertedPayment] = await conn.execute(
          `INSERT INTO PAYMENT_TABLE (bill_id, amount_paid, payment_method, reference_no)
           VALUES (?, ?, ?, ?)`,
          [billId, amountPaid, payment.payment_method, payment.reference_no ? String(payment.reference_no).trim() : null]
        );
        paymentId = Number(insertedPayment.insertId);
      }

      // 6. Audit log
      await logActivity(conn, {
        userId: user.user_id,
        action: 'ADD',
        tableName: 'BILLING_TABLE',
        recordId: billId,
        details: `Issued bill #${billId} (total ${totalAmount.toFixed(2)}, status ${billStatus}) for appointment ${appointmentId}`,
      });

      return {
        bill_id: billId,
        appointment_id: appointmentId,
        subtotal,
        discount,
        total_amount: totalAmount,
        bill_status: billStatus,
        payment_id: paymentId,
        low_stock_alerts: lowStockAlerts,
      };
    });

    res.status(201).json(result);
  } catch (err) {
    const status = err.status || 500;
    if (status >= 500) console.error('[billing] error:', err.message);
    res.status(status).json({ error: status >= 500 ? 'Unable to process billing right now.' : err.message });
  }
};

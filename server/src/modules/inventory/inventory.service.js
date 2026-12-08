import { Errors } from '../../shared/errors.js';
import { withTransaction } from '../../shared/transaction.js';
import * as repo from './inventory.repository.js';

/**
 * Tính giá vốn bình quân gia quyền sau khi nhập/điều chỉnh kho.
 * Chỉ tính lại giá vốn đối với phiếu nhập (IMPORT) có số lượng dương.
 */
export function computeWeightedAvgCost({ oldOnHand, oldAvgCost, delta, unitCost, docType }) {
  const newOnHand = Number(oldOnHand) + Number(delta);
  if (docType !== 'IMPORT' || delta <= 0 || newOnHand <= 0) {
    return Number(oldAvgCost);
  }
  const totalValue = Number(oldOnHand) * Number(oldAvgCost) + Number(delta) * Number(unitCost);
  return Math.round(totalValue / newOnHand);
}

/** Tạo mới nhà cung cấp. */
export async function createSupplier(data) {
  return { id: await repo.insertSupplier(data) };
}

/** Cập nhật thông tin nhà cung cấp theo ID. */
export async function updateSupplier(id, data) {
  const affected = await repo.updateSupplier(id, data);
  if (affected === 0) throw Errors.notFound('Supplier not found');
  return { updated: true };
}

/** Lấy chi tiết phiếu kho kèm danh sách dòng hàng. */
export async function getStockDocumentDetail(id) {
  const doc = await repo.findStockDocumentById(id);
  if (!doc) throw Errors.notFound('Stock document not found');
  return doc;
}

/** Tạo mới phiếu kho ở trạng thái DRAFT. */
export async function createStockDocument(userId, data) {
  const id = await withTransaction((conn) => repo.insertStockDocument(conn, userId, data));
  return { id, status: 'DRAFT' };
}

/** Ghi sổ phiếu kho trong transaction: khóa phiếu, cập nhật tồn kho, tính giá vốn và ghi nhật ký biến động. */
export async function postStockDocument(docId, userId) {
  await withTransaction(async (conn) => {
    const doc = await repo.lockStockDocument(conn, docId);
    if (!doc) throw Errors.notFound('Stock document not found');
    if (doc.status !== 'DRAFT') {
      throw Errors.conflict('Stock document is already posted or cancelled');
    }

    const items = await repo.findStockDocumentItemsForPost(conn, doc.id);
    for (const item of items) {
      const inv = await repo.lockInventoryByVariantId(conn, item.variant_id);
      if (!inv) {
        throw Errors.notFound(`Inventory record missing for variant ${item.variant_id}`);
      }

      const newOnHand = Number(inv.on_hand) + Number(item.quantity_delta);
      // Không cho phép tồn thực tế giảm xuống thấp hơn số lượng đang giữ cho đơn hàng
      if (newOnHand < Number(inv.reserved)) {
        throw Errors.conflict(
          `Resulting on_hand cannot be less than reserved for variant ${item.variant_id}`
        );
      }

      const newAvgCost = computeWeightedAvgCost({
        oldOnHand: inv.on_hand,
        oldAvgCost: inv.avg_unit_cost,
        delta: item.quantity_delta,
        unitCost: item.unit_cost,
        docType: doc.type,
      });

      await repo.updateInventoryBalance(conn, item.variant_id, {
        onHand: newOnHand,
        avgUnitCost: newAvgCost,
      });
      await repo.insertInventoryMovement(conn, {
        variantId: item.variant_id,
        documentId: doc.id,
        actorId: userId,
        action: doc.type,
        onHandDelta: item.quantity_delta,
        onHandAfter: newOnHand,
        reservedAfter: inv.reserved,
        unitCost: item.unit_cost,
        eventKey: `doc:${doc.id}:variant:${item.variant_id}`,
        note: item.note || doc.note || null,
      });
    }

    await repo.markStockDocumentPosted(conn, doc.id, userId);
  });

  return { id: docId, status: 'POSTED' };
}


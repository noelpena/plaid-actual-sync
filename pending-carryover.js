// When a pending charge posts, Plaid sends the posted version as a new
// transaction (new transaction_id, pending_transaction_id = the old id) and
// lists the pending id in removed[]. Importing the posted one fresh and
// deleting the pending one throws away whatever was set on it in Actual
// (category, notes, payee).
//
// Instead, move the posted id onto the existing Actual transaction. The
// regular importTransactions call then matches it by imported_id and updates
// date, amount and cleared in place, keeping the category. The pending id is
// taken out of removedIds so it isn't deleted.
//
// `api` is @actual-app/api (passed in so tests can fake it).
// Returns how many transactions were carried over.
export async function carryOverPending(api, actualAccountId, plaidTxns, removedIds) {
  const postedIdByPendingId = new Map();
  for (const t of plaidTxns) {
    if (!t.pending && t.pending_transaction_id) {
      postedIdByPendingId.set(t.pending_transaction_id, t.transaction_id);
    }
  }
  if (postedIdByPendingId.size === 0) return 0;

  const existing = await api.getTransactions(actualAccountId);
  const importedIds = new Set(existing.map(t => t.imported_id).filter(Boolean));

  let moved = 0;
  for (const tx of existing) {
    const postedId = tx.imported_id && postedIdByPendingId.get(tx.imported_id);
    if (!postedId) continue;
    // The posted version is already in Actual (an older sync imported it):
    // leave both alone and let the normal delete handle the pending one.
    if (importedIds.has(postedId)) continue;
    await api.updateTransaction(tx.id, { imported_id: postedId });
    removedIds.delete(tx.imported_id);
    moved++;
  }
  return moved;
}

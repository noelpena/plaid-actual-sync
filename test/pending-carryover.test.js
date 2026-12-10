import { test } from "node:test";
import assert from "node:assert/strict";
import { carryOverPending } from "../pending-carryover.js";

function fakeApi(transactions) {
  const updates = [];
  return {
    updates,
    getTransactions: async (accountId) => {
      assert.equal(accountId, "acct-1");
      return transactions;
    },
    updateTransaction: async (id, fields) => { updates.push({ id, fields }); },
  };
}

const posted = { transaction_id: "posted-1", pending_transaction_id: "pending-1", pending: false };

test("moves the posted id onto the categorized pending transaction and keeps it", async () => {
  const api = fakeApi([{ id: "a1", imported_id: "pending-1", category: "phone" }]);
  const removed = new Set(["pending-1"]);
  const moved = await carryOverPending(api, "acct-1", [posted], removed);
  assert.equal(moved, 1);
  assert.deepEqual(api.updates, [{ id: "a1", fields: { imported_id: "posted-1" } }]);
  assert.equal(removed.has("pending-1"), false);
});

test("does nothing when no transaction links to a pending one", async () => {
  const api = fakeApi([{ id: "a1", imported_id: "pending-1" }]);
  const removed = new Set(["pending-1"]);
  const plain = { transaction_id: "x", pending: false, pending_transaction_id: null };
  assert.equal(await carryOverPending(api, "acct-1", [plain], removed), 0);
  assert.deepEqual(api.updates, []);
  assert.ok(removed.has("pending-1"));
});

test("leaves things alone when the posted version is already in Actual", async () => {
  const api = fakeApi([
    { id: "a1", imported_id: "pending-1" },
    { id: "a2", imported_id: "posted-1" },
  ]);
  const removed = new Set(["pending-1"]);
  assert.equal(await carryOverPending(api, "acct-1", [posted], removed), 0);
  assert.deepEqual(api.updates, []);
  assert.ok(removed.has("pending-1"));
});

test("a reversed pending charge (no posted version) is still deleted", async () => {
  const api = fakeApi([{ id: "a1", imported_id: "pending-9" }]);
  const removed = new Set(["pending-9"]);
  assert.equal(await carryOverPending(api, "acct-1", [posted], removed), 0);
  assert.ok(removed.has("pending-9"));
});

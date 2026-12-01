const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const { test, before, after, beforeEach } = require("node:test");
const fs = require("node:fs");

let testEnv;
const PROJECT_ID = process.env.GCP_PROJECT || "demo-no-project";
const ALICE_UID = "alice_store_01";
const BOB_UID = "bob_store_02";

const [emulatorHost, emulatorPortStr] = (
  process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8085"
).split(":");
const emulatorPort = parseInt(emulatorPortStr, 10);

function validReturnPayload(uid, overrides = {}) {
  const ts = new Date(Date.now() - 1000);
  return {
    userId: uid,
    returnNumber: "RTR-20261201-001",
    requestDateEpochDay: 20788,
    staffName: "Budi Santoso",
    returnType: "SUPPLIER",
    partnerName: "PT Indofood Sukses Makmur",
    itemName: "Indomie Goreng 85g",
    sku: "8998866200011",
    quantity: 2,
    unit: "dus",
    unitPrice: 112000,
    totalValue: 224000,
    reason: "Barang rusak/penyok",
    status: "WAITING",
    notes: "Kemasan kardus basah saat penerimaan",
    resolutionType: "NONE",
    followUpNote: "",
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

function validHistoryPayload(uid, returnId, overrides = {}) {
  return {
    userId: uid,
    returnId,
    returnNumber: "RTR-20261201-001",
    previousStatus: "NONE",
    newStatus: "WAITING",
    resolutionType: "NONE",
    followUpNote: "Pengajuan awal dicatat",
    changedBy: "Budi Santoso",
    changedAt: new Date(Date.now() - 1000),
    ...overrides,
  };
}

before(async () => {
  const rules = fs.readFileSync("./firestore.rules", "utf8");
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules,
      host: emulatorHost,
      port: emulatorPort,
    },
  });
});

after(async () => {
  if (testEnv) {
    await testEnv.cleanup();
  }
});

beforeEach(async () => {
  if (testEnv) {
    await testEnv.clearFirestore();
  }
});

test("Unauthenticated user: denied read and write on user profile, returns, and return_history", async () => {
  const unauthDb = testEnv.unauthenticatedContext().firestore();
  await assertFails(unauthDb.collection("users").doc(ALICE_UID).get());
  await assertFails(
    unauthDb.collection("users").doc(ALICE_UID).collection("returns").get()
  );
  await assertFails(
    unauthDb.collection("users").doc(ALICE_UID).collection("return_history").get()
  );
  await assertFails(
    unauthDb
      .collection("users")
      .doc(ALICE_UID)
      .collection("returns")
      .doc("ret_1")
      .set(validReturnPayload(ALICE_UID))
  );
  await assertFails(
    unauthDb
      .collection("users")
      .doc(ALICE_UID)
      .collection("return_history")
      .doc("hist_1")
      .set(validHistoryPayload(ALICE_UID, "ret_1"))
  );
});

test("Authenticated owner: user profile create and update succeed, list fails", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const ts = new Date(Date.now() - 1000);

  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).set({
      userId: ALICE_UID,
      displayName: "Toko Berkah",
      seededSampleData: false,
      createdAt: ts,
      updatedAt: ts,
    })
  );

  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).update({
      seededSampleData: true,
      updatedAt: new Date(Date.now() - 500),
    })
  );

  await assertFails(aliceDb.collection("users").get());
});

test("Authenticated owner: Kotlin-mirrored return create, query, quick status update, full edit, and delete succeed", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const returnsCol = aliceDb
    .collection("users")
    .doc(ALICE_UID)
    .collection("returns");

  await assertSucceeds(
    returnsCol.doc("ret_001").set(validReturnPayload(ALICE_UID))
  );

  const minimal = validReturnPayload(ALICE_UID, {
    returnNumber: "RTR-20261201-002",
    returnType: "CUSTOMER",
    partnerName: "Ibu Siti",
    status: "COMPLETED",
    resolutionType: "EXCHANGE",
  });
  delete minimal.notes;
  delete minimal.followUpNote;
  await assertSucceeds(returnsCol.doc("ret_002").set(minimal));

  await assertSucceeds(returnsCol.orderBy("requestDateEpochDay", "desc").get());

  await assertSucceeds(
    returnsCol.doc("ret_001").update({
      status: "SENT_TO_SUPPLIER",
      resolutionType: "CREDIT_NOTE",
      followUpNote: "SJ-RET-2026-881",
      updatedAt: new Date(Date.now() - 500),
    })
  );

  await assertSucceeds(
    returnsCol.doc("ret_001").update({
      returnNumber: "RTR-20261201-001",
      requestDateEpochDay: 20788,
      staffName: "Budi Santoso",
      returnType: "SUPPLIER",
      partnerName: "PT Indofood CBP",
      itemName: "Indomie Goreng 85g",
      sku: "8998866200011",
      quantity: 3,
      unit: "dus",
      unitPrice: 112000,
      totalValue: 336000,
      reason: "Mendekati/lewat kedaluwarsa",
      status: "PROCESSING",
      notes: "Dicek ulang di gudang",
      photoBase64: "",
      resolutionType: "CREDIT_NOTE",
      followUpNote: "SJ-RET-2026-881",
      updatedAt: new Date(Date.now() - 200),
    })
  );

  await assertSucceeds(returnsCol.doc("ret_002").delete());
});

test("Authenticated owner: return_history create, query, and delete succeed; updates are denied (immutable audit log)", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const historyCol = aliceDb
    .collection("users")
    .doc(ALICE_UID)
    .collection("return_history");

  await assertSucceeds(
    historyCol.doc("hist_001").set(validHistoryPayload(ALICE_UID, "ret_001"))
  );

  await assertSucceeds(historyCol.orderBy("changedAt", "desc").get());

  // Audit history cannot be mutated after creation
  await assertFails(
    historyCol.doc("hist_001").update({
      newStatus: "COMPLETED",
    })
  );

  // Reject invalid previousStatus
  await assertFails(
    historyCol
      .doc("hist_bad")
      .set(validHistoryPayload(ALICE_UID, "ret_001", { previousStatus: "BAD" }))
  );

  await assertSucceeds(historyCol.doc("hist_001").delete());
});

test("Cross-user isolation: Bob cannot read, list, update, or delete Alice's returns or return_history", async () => {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await context
      .firestore()
      .collection("users")
      .doc(ALICE_UID)
      .collection("returns")
      .doc("alice_ret")
      .set(validReturnPayload(ALICE_UID));
    await context
      .firestore()
      .collection("users")
      .doc(ALICE_UID)
      .collection("return_history")
      .doc("alice_hist")
      .set(validHistoryPayload(ALICE_UID, "alice_ret"));
  });

  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const aliceReturns = bobDb
    .collection("users")
    .doc(ALICE_UID)
    .collection("returns");
  const aliceHistory = bobDb
    .collection("users")
    .doc(ALICE_UID)
    .collection("return_history");

  await assertFails(aliceReturns.doc("alice_ret").get());
  await assertFails(aliceReturns.get());
  await assertFails(
    aliceReturns.doc("alice_ret").update({
      status: "REJECTED",
      resolutionType: "NONE",
      followUpNote: "Sabotage",
      updatedAt: new Date(Date.now() - 500),
    })
  );
  await assertFails(aliceReturns.doc("alice_ret").delete());

  await assertFails(aliceHistory.doc("alice_hist").get());
  await assertFails(aliceHistory.get());
  await assertFails(aliceHistory.doc("alice_hist").delete());
});

test("Security & schema guards: reject @DocumentId field, future timestamp, ghost fields, immutable mutation, invalid status/qty", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const returnsCol = aliceDb
    .collection("users")
    .doc(ALICE_UID)
    .collection("returns");

  await assertSucceeds(
    returnsCol.doc("ret_valid").set(validReturnPayload(ALICE_UID))
  );

  await assertFails(
    returnsCol
      .doc("ret_bad_id")
      .set(validReturnPayload(ALICE_UID, { id: "ret_bad_id" }))
  );

  await assertFails(
    returnsCol
      .doc("ret_ghost")
      .set(validReturnPayload(ALICE_UID, { isAdmin: true }))
  );

  await assertFails(
    returnsCol.doc("ret_future").set(
      validReturnPayload(ALICE_UID, {
        createdAt: new Date(Date.now() + 60000),
      })
    )
  );

  await assertFails(
    returnsCol
      .doc("ret_bad_status")
      .set(validReturnPayload(ALICE_UID, { status: "UNKNOWN_STATUS" }))
  );

  await assertFails(
    returnsCol
      .doc("ret_bad_qty")
      .set(validReturnPayload(ALICE_UID, { quantity: 0 }))
  );

  await assertFails(
    returnsCol.doc("ret_valid").update({
      createdAt: new Date(Date.now() - 500),
      updatedAt: new Date(Date.now() - 500),
    })
  );

  await assertFails(
    returnsCol.doc("ret_valid").update({
      userId: BOB_UID,
      updatedAt: new Date(Date.now() - 500),
    })
  );
});

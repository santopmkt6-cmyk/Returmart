const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const { test, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

let testEnv;
const PROJECT_ID = process.env.GCP_PROJECT || "demo-no-project";
const ALICE_UID = "alice_store_01";
const BOB_UID = "bob_store_02";

const ADMIN_UID = "admin_toko_utama_01";
const ADMIN_EMAIL = "santopmkt6@gmail.com";
const CASHIER_UID = "cashier_siti_02";
const CASHIER_EMAIL = "kasir1@gmail.com";
const STRANGER_UID = "stranger_udin_03";
const STRANGER_EMAIL = "orangluar@gmail.com";
const MAIN_STORE_ID = "toko_utama";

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

function validStoreWorkspacePayload(ownerUid = ADMIN_UID, allowedEmails = [ADMIN_EMAIL], overrides = {}) {
  const ts = new Date(Date.now() - 1000);
  return {
    storeId: MAIN_STORE_ID,
    storeName: "Toko Utama",
    ownerUid,
    ownerEmail: ADMIN_EMAIL,
    allowedEmails,
    memberPermissions: {},
    migratedLegacyReturns: false,
    seededSampleData: false,
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

function validSharedReturnPayload(uid, allowedEmails = [ADMIN_EMAIL], overrides = {}) {
  return validReturnPayload(uid, {
    ownerEmail: ADMIN_EMAIL,
    allowedEmails,
    ...overrides,
  });
}

function validSharedHistoryPayload(uid, returnId, allowedEmails = [ADMIN_EMAIL], overrides = {}) {
  return validHistoryPayload(uid, returnId, {
    ownerEmail: ADMIN_EMAIL,
    allowedEmails,
    ...overrides,
  });
}

function adminContext(email = ADMIN_EMAIL, emailVerified = true, provider = "google.com") {
  return testEnv.authenticatedContext(ADMIN_UID, {
    email,
    email_verified: emailVerified,
    firebase: { sign_in_provider: provider },
  });
}

function cashierContext(email = CASHIER_EMAIL, emailVerified = true, provider = "google.com") {
  return testEnv.authenticatedContext(CASHIER_UID, {
    email,
    email_verified: emailVerified,
    firebase: { sign_in_provider: provider },
  });
}

function strangerContext(email = STRANGER_EMAIL, emailVerified = true, provider = "google.com") {
  return testEnv.authenticatedContext(STRANGER_UID, {
    email,
    email_verified: emailVerified,
    firebase: { sign_in_provider: provider },
  });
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
  await assertFails(unauthDb.collection("stores").doc(MAIN_STORE_ID).get());
  await assertFails(
    unauthDb
      .collection("stores")
      .doc(MAIN_STORE_ID)
      .collection("returns")
      .where("allowedEmails", "array-contains", ADMIN_EMAIL)
      .get()
  );
});

test("Legacy user path: verified owner can read for migration, unverified denied, and all writes/deletes denied", async () => {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const seedDb = context.firestore();
    const ts = new Date(Date.now() - 1000);
    await seedDb.collection("users").doc(ALICE_UID).set({
      userId: ALICE_UID,
      displayName: "Toko Berkah",
      seededSampleData: true,
      createdAt: ts,
      updatedAt: ts,
    });
    await seedDb
      .collection("users")
      .doc(ALICE_UID)
      .collection("returns")
      .doc("ret_001")
      .set(validReturnPayload(ALICE_UID));
    await seedDb
      .collection("users")
      .doc(ALICE_UID)
      .collection("return_history")
      .doc("hist_001")
      .set(validHistoryPayload(ALICE_UID, "ret_001"));
  });

  // Unverified email cannot read legacy path
  const unverifiedAlice = testEnv
    .authenticatedContext(ALICE_UID, {
      email: "alice@gmail.com",
      email_verified: false,
      firebase: { sign_in_provider: "google.com" },
    })
    .firestore();
  await assertFails(unverifiedAlice.collection("users").doc(ALICE_UID).get());
  await assertFails(unverifiedAlice.collection("users").doc(ALICE_UID).collection("returns").get());

  // Verified owner can read legacy records for 1-time migration
  const aliceDb = testEnv
    .authenticatedContext(ALICE_UID, {
      email: "alice@gmail.com",
      email_verified: true,
      firebase: { sign_in_provider: "google.com" },
    })
    .firestore();
  await assertSucceeds(aliceDb.collection("users").doc(ALICE_UID).get());
  await assertSucceeds(aliceDb.collection("users").doc(ALICE_UID).collection("returns").get());
  await assertSucceeds(aliceDb.collection("users").doc(ALICE_UID).collection("return_history").get());

  // All writes & deletes on legacy path are strictly denied even for owner
  const ts = new Date(Date.now() - 500);
  await assertFails(aliceDb.collection("users").get());
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).set({
      userId: ALICE_UID,
      displayName: "New",
      seededSampleData: false,
      createdAt: ts,
      updatedAt: ts,
    })
  );
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).collection("returns").doc("ret_002").set(validReturnPayload(ALICE_UID))
  );
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).collection("returns").doc("ret_001").update({
      status: "COMPLETED",
      updatedAt: ts,
    })
  );
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).collection("returns").doc("ret_001").delete()
  );
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).collection("return_history").doc("hist_001").delete()
  );
});

test("Cross-user isolation: Bob cannot read or list Alice's legacy returns or return_history", async () => {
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

  const bobDb = testEnv
    .authenticatedContext(BOB_UID, {
      email: "bob@gmail.com",
      email_verified: true,
      firebase: { sign_in_provider: "google.com" },
    })
    .firestore();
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
  await assertFails(aliceReturns.doc("alice_ret").delete());
  await assertFails(aliceHistory.doc("alice_hist").get());
  await assertFails(aliceHistory.get());
  await assertFails(aliceHistory.doc("alice_hist").delete());
});

test("Toko Utama bootstrap: only verified Admin can create /stores/toko_utama; non-admin & unverified emails denied", async () => {
  const strangerDb = strangerContext().firestore();
  await assertFails(
    strangerDb
      .collection("stores")
      .doc(MAIN_STORE_ID)
      .set(validStoreWorkspacePayload(STRANGER_UID, [ADMIN_EMAIL, STRANGER_EMAIL]))
  );

  // Unverified Admin email spoofing must fail
  const unverifiedAdminDb = adminContext(ADMIN_EMAIL, false).firestore();
  await assertFails(
    unverifiedAdminDb
      .collection("stores")
      .doc(MAIN_STORE_ID)
      .set(validStoreWorkspacePayload(ADMIN_UID, [ADMIN_EMAIL]))
  );

  // Verified Admin succeeds (mixed case token email normalized by .lower())
  const adminDb = adminContext("SantoPMKT6@gmail.com", true).firestore();
  await assertSucceeds(
    adminDb
      .collection("stores")
      .doc(MAIN_STORE_ID)
      .set(validStoreWorkspacePayload(ADMIN_UID, [ADMIN_EMAIL]))
  );

  // Store listing across /stores is always denied
  await assertFails(adminDb.collection("stores").get());
});

test("Toko Utama RBAC: Admin invites cashier, edits storeName, cashier CANNOT delete or alter allowedEmails", async () => {
  const adminDb = adminContext().firestore();
  const storeRef = adminDb.collection("stores").doc(MAIN_STORE_ID);
  const adminReturnsCol = storeRef.collection("returns");
  const adminHistoryCol = storeRef.collection("return_history");

  await assertSucceeds(
    storeRef.set(validStoreWorkspacePayload(ADMIN_UID, [ADMIN_EMAIL], { migratedLegacyReturns: true }))
  );

  // Admin edits storeName
  await assertSucceeds(
    storeRef.update({
      storeName: "Minimarket Berkah Jaya",
      updatedAt: new Date(Date.now() - 500),
    })
  );

  // Admin creates initial return & history
  await assertSucceeds(
    adminReturnsCol.doc("ret_toko_1").set(validSharedReturnPayload(ADMIN_UID, [ADMIN_EMAIL]))
  );
  await assertSucceeds(
    adminHistoryCol.doc("hist_toko_1").set(validSharedHistoryPayload(ADMIN_UID, "ret_toko_1", [ADMIN_EMAIL]))
  );

  // Before invite, cashier cannot read store, list returns, or create return
  const cashierDb = cashierContext().firestore();
  const cashierStoreRef = cashierDb.collection("stores").doc(MAIN_STORE_ID);
  const cashierReturnsCol = cashierStoreRef.collection("returns");
  const cashierHistoryCol = cashierStoreRef.collection("return_history");

  await assertFails(cashierStoreRef.get());
  await assertFails(cashierReturnsCol.doc("ret_toko_1").get());
  await assertFails(cashierReturnsCol.get());
  await assertFails(
    cashierReturnsCol.where("allowedEmails", "array-contains", ADMIN_EMAIL).get()
  );
  const earlySnap = await assertSucceeds(
    cashierReturnsCol.where("allowedEmails", "array-contains", CASHIER_EMAIL).get()
  );
  assert.equal(earlySnap.size, 0);
  await assertFails(
    cashierReturnsCol.doc("ret_cashier_early").set(
      validSharedReturnPayload(CASHIER_UID, [ADMIN_EMAIL, CASHIER_EMAIL])
    )
  );

  // Admin invites cashier in /stores/toko_utama and propagates allowedEmails to existing docs
  const updatedWhitelist = [ADMIN_EMAIL, CASHIER_EMAIL];
  await assertSucceeds(
    storeRef.update({
      allowedEmails: updatedWhitelist,
      memberPermissions: {
        [CASHIER_EMAIL]: {
          create: true,
          edit: true,
          updateStatus: true,
          export: true,
        },
      },
      updatedAt: new Date(Date.now() - 400),
    })
  );
  await assertSucceeds(
    adminReturnsCol.doc("ret_toko_1").update({
      allowedEmails: updatedWhitelist,
      updatedAt: new Date(Date.now() - 300),
    })
  );
  await assertSucceeds(
    adminHistoryCol.doc("hist_toko_1").update({
      allowedEmails: updatedWhitelist,
    })
  );

  // Invited cashier can now read store workspace and list shared returns & history without composite index
  await assertSucceeds(cashierStoreRef.get());
  await assertSucceeds(
    cashierReturnsCol.where("allowedEmails", "array-contains", CASHIER_EMAIL).get()
  );
  await assertSucceeds(
    cashierHistoryCol.where("allowedEmails", "array-contains", CASHIER_EMAIL).get()
  );

  // Cashier CANNOT edit storeName
  await assertFails(
    cashierStoreRef.update({
      storeName: "Nama Bajakan",
      updatedAt: new Date(Date.now() - 250),
    })
  );

  // Cashier can create a new return & history using store's exact ownerEmail & allowedEmails
  await assertSucceeds(
    cashierReturnsCol.doc("ret_cashier_1").set(
      validSharedReturnPayload(CASHIER_UID, updatedWhitelist, {
        returnNumber: "RTR-20261202-001",
        staffName: "Kasir Siti",
      })
    )
  );
  await assertSucceeds(
    cashierHistoryCol.doc("hist_cashier_1").set(
      validSharedHistoryPayload(CASHIER_UID, "ret_cashier_1", updatedWhitelist, {
        returnNumber: "RTR-20261202-001",
        changedBy: "Kasir Siti",
      })
    )
  );

  // Cashier can quick-update status & perform full edit on existing return
  await assertSucceeds(
    cashierReturnsCol.doc("ret_toko_1").update({
      status: "PROCESSING",
      resolutionType: "CREDIT_NOTE",
      followUpNote: "Diproses oleh kasir shift 2",
      updatedAt: new Date(Date.now() - 200),
    })
  );

  // Cashier CANNOT tamper with allowedEmails, ownerEmail, or userId
  await assertFails(
    cashierStoreRef.update({
      allowedEmails: [ADMIN_EMAIL, CASHIER_EMAIL, STRANGER_EMAIL],
      updatedAt: new Date(Date.now() - 150),
    })
  );
  await assertFails(
    cashierReturnsCol.doc("ret_cashier_1").update({
      allowedEmails: [ADMIN_EMAIL],
      updatedAt: new Date(Date.now() - 150),
    })
  );
  await assertFails(
    cashierReturnsCol.doc("ret_cashier_1").set(
      validSharedReturnPayload(CASHIER_UID, [ADMIN_EMAIL, CASHIER_EMAIL, STRANGER_EMAIL]),
      { merge: false }
    )
  );

  // Cashier CANNOT mutate history content
  await assertFails(
    cashierHistoryCol.doc("hist_cashier_1").update({
      newStatus: "COMPLETED",
    })
  );

  // STRICT RBAC: Cashier CANNOT delete any return or history (even ones they created!)
  await assertFails(cashierReturnsCol.doc("ret_cashier_1").delete());
  await assertFails(cashierReturnsCol.doc("ret_toko_1").delete());
  await assertFails(cashierHistoryCol.doc("hist_cashier_1").delete());

  // Uninvited stranger still completely denied from store & docs, sees 0 docs on filtered list
  const strangerDb = strangerContext().firestore();
  await assertFails(strangerDb.collection("stores").doc(MAIN_STORE_ID).get());
  await assertFails(
    strangerDb
      .collection("stores")
      .doc(MAIN_STORE_ID)
      .collection("returns")
      .doc("ret_toko_1")
      .get()
  );
  await assertFails(
    strangerDb
      .collection("stores")
      .doc(MAIN_STORE_ID)
      .collection("returns")
      .get()
  );
  const strangerSnap = await assertSucceeds(
    strangerDb
      .collection("stores")
      .doc(MAIN_STORE_ID)
      .collection("returns")
      .where("allowedEmails", "array-contains", STRANGER_EMAIL)
      .get()
  );
  assert.equal(strangerSnap.size, 0);

  // Admin CAN delete returns & history
  await assertSucceeds(adminReturnsCol.doc("ret_cashier_1").delete());
  await assertSucceeds(adminHistoryCol.doc("hist_cashier_1").delete());

  // Admin CANNOT remove themselves from allowedEmails while still ownerEmail
  await assertFails(
    storeRef.update({
      allowedEmails: [CASHIER_EMAIL],
      updatedAt: new Date(Date.now() - 100),
    })
  );
});

test("Granular task permissions: unconfigured member defaults to read-only (Lihat Saja) and restricted cashier can only perform assigned tasks", async () => {
  const adminDb = adminContext().firestore();
  const storeRef = adminDb.collection("stores").doc(MAIN_STORE_ID);
  const adminReturnsCol = storeRef.collection("returns");
  const whitelist = [ADMIN_EMAIL, CASHIER_EMAIL];

  // Setup store with CASHIER_EMAIL in allowedEmails but NO memberPermissions entry
  await assertSucceeds(
    storeRef.set(
      validStoreWorkspacePayload(ADMIN_UID, whitelist, {
        migratedLegacyReturns: true,
        memberPermissions: {},
      })
    )
  );
  await assertSucceeds(
    adminReturnsCol.doc("ret_base_1").set(validSharedReturnPayload(ADMIN_UID, whitelist))
  );

  const cashierDb = cashierContext().firestore();
  const cashierReturnsCol = cashierDb.collection("stores").doc(MAIN_STORE_ID).collection("returns");
  const cashierHistoryCol = cashierDb.collection("stores").doc(MAIN_STORE_ID).collection("return_history");

  // Unconfigured member defaults to READ-ONLY: can read, CANNOT create/edit/updateStatus
  await assertSucceeds(
    cashierReturnsCol.where("allowedEmails", "array-contains", CASHIER_EMAIL).get()
  );
  await assertFails(
    cashierReturnsCol.doc("ret_default_denied").set(
      validSharedReturnPayload(CASHIER_UID, whitelist)
    )
  );
  await assertFails(
    cashierReturnsCol.doc("ret_base_1").update({
      status: "PROCESSING",
      resolutionType: "NONE",
      followUpNote: "Harus ditolak",
      updatedAt: new Date(Date.now() - 400),
    })
  );

  // Admin explicitly grants create=true only
  await assertSucceeds(
    storeRef.update({
      memberPermissions: {
        [CASHIER_EMAIL]: {
          create: true,
          edit: false,
          updateStatus: false,
          export: false,
        },
      },
      updatedAt: new Date(Date.now() - 350),
    })
  );

  // Cashier with create=true can create a new return + initial history
  await assertSucceeds(
    cashierReturnsCol.doc("ret_created_by_cashier").set(
      validSharedReturnPayload(CASHIER_UID, whitelist, {
        returnNumber: "RTR-20261202-010",
        staffName: "Kasir Siti",
      })
    )
  );
  await assertSucceeds(
    cashierHistoryCol.doc("hist_created_by_cashier").set(
      validSharedHistoryPayload(CASHIER_UID, "ret_created_by_cashier", whitelist)
    )
  );

  // Cashier with edit=false, updateStatus=false CANNOT quick-update status or full-edit
  await assertFails(
    cashierReturnsCol.doc("ret_base_1").update({
      status: "PROCESSING",
      resolutionType: "NONE",
      followUpNote: "Coba ubah status",
      updatedAt: new Date(Date.now() - 300),
    })
  );
  await assertFails(
    cashierReturnsCol.doc("ret_base_1").update({
      returnNumber: "RTR-20261201-001",
      requestDateEpochDay: 20788,
      staffName: "Kasir Siti",
      returnType: "SUPPLIER",
      partnerName: "PT Indofood Sukses Makmur",
      itemName: "Indomie Goreng 85g",
      sku: "8998866200011",
      quantity: 5,
      unit: "dus",
      unitPrice: 112000,
      totalValue: 560000,
      reason: "Barang rusak/penyok",
      status: "WAITING",
      notes: "Coba edit qty",
      photoBase64: "",
      resolutionType: "NONE",
      followUpNote: "",
      updatedAt: new Date(Date.now() - 300),
    })
  );

  // Switch permissions: edit=true, create=false, updateStatus=false
  await assertSucceeds(
    storeRef.update({
      memberPermissions: {
        [CASHIER_EMAIL]: {
          create: false,
          edit: true,
          updateStatus: false,
          export: true,
        },
      },
      updatedAt: new Date(Date.now() - 250),
    })
  );

  // Now create is denied
  await assertFails(
    cashierReturnsCol.doc("ret_denied_create").set(
      validSharedReturnPayload(CASHIER_UID, whitelist, {
        returnNumber: "RTR-20261202-011",
      })
    )
  );

  // Full edit keeping same status succeeds
  await assertSucceeds(
    cashierReturnsCol.doc("ret_base_1").update({
      returnNumber: "RTR-20261201-001",
      requestDateEpochDay: 20788,
      staffName: "Kasir Siti",
      returnType: "SUPPLIER",
      partnerName: "PT Indofood Sukses Makmur",
      itemName: "Indomie Goreng 85g",
      sku: "8998866200011",
      quantity: 5,
      unit: "dus",
      unitPrice: 112000,
      totalValue: 560000,
      reason: "Barang rusak/penyok",
      status: "WAITING",
      notes: "Edit qty diizinkan",
      photoBase64: "",
      resolutionType: "NONE",
      followUpNote: "",
      updatedAt: new Date(Date.now() - 200),
    })
  );

  // Full edit trying to change status while updateStatus=false FAILS
  await assertFails(
    cashierReturnsCol.doc("ret_base_1").update({
      returnNumber: "RTR-20261201-001",
      requestDateEpochDay: 20788,
      staffName: "Kasir Siti",
      returnType: "SUPPLIER",
      partnerName: "PT Indofood Sukses Makmur",
      itemName: "Indomie Goreng 85g",
      sku: "8998866200011",
      quantity: 5,
      unit: "dus",
      unitPrice: 112000,
      totalValue: 560000,
      reason: "Barang rusak/penyok",
      status: "COMPLETED",
      notes: "Coba bypass status lewat edit",
      photoBase64: "",
      resolutionType: "REFUND",
      followUpNote: "",
      updatedAt: new Date(Date.now() - 150),
    })
  );
});

test("Ownership transfer: Admin transfers primary ownership to registered member; new Admin gains full control & former Admin loses admin privileges", async () => {
  const adminDb = adminContext().firestore();
  const storeRef = adminDb.collection("stores").doc(MAIN_STORE_ID);
  const adminReturnsCol = storeRef.collection("returns");
  const adminHistoryCol = storeRef.collection("return_history");
  const whitelist = [ADMIN_EMAIL, CASHIER_EMAIL];

  await assertSucceeds(
    storeRef.set(validStoreWorkspacePayload(ADMIN_UID, whitelist, { migratedLegacyReturns: true }))
  );
  await assertSucceeds(
    adminReturnsCol.doc("ret_xfer_1").set(validSharedReturnPayload(ADMIN_UID, whitelist))
  );
  await assertSucceeds(
    adminHistoryCol.doc("hist_xfer_1").set(validSharedHistoryPayload(ADMIN_UID, "ret_xfer_1", whitelist))
  );

  const cashierDb = cashierContext().firestore();
  const cashierStoreRef = cashierDb.collection("stores").doc(MAIN_STORE_ID);

  // Non-admin cannot transfer ownership
  await assertFails(
    cashierStoreRef.update({
      ownerEmail: CASHIER_EMAIL,
      updatedAt: new Date(Date.now() - 400),
    })
  );

  // Admin cannot transfer ownership to an email not in allowedEmails
  await assertFails(
    storeRef.update({
      ownerEmail: STRANGER_EMAIL,
      updatedAt: new Date(Date.now() - 400),
    })
  );

  // Atomic single-batch ownership transfer: update returns, history, and /stores/toko_utama together
  const transferBatch = adminDb.batch();
  transferBatch.update(adminReturnsCol.doc("ret_xfer_1"), {
    ownerEmail: CASHIER_EMAIL,
    updatedAt: new Date(Date.now() - 350),
  });
  transferBatch.update(adminHistoryCol.doc("hist_xfer_1"), {
    ownerEmail: CASHIER_EMAIL,
  });
  transferBatch.update(storeRef, {
    ownerEmail: CASHIER_EMAIL,
    memberPermissions: {
      [ADMIN_EMAIL]: {
        create: true,
        edit: true,
        updateStatus: false,
        export: true,
      },
    },
    updatedAt: new Date(Date.now() - 300),
  });
  await assertSucceeds(transferBatch.commit());

  // Former Admin can NO LONGER edit storeName, manage team, or delete returns
  await assertFails(
    storeRef.update({
      storeName: "Coba Ganti Setelah Transfer",
      updatedAt: new Date(Date.now() - 250),
    })
  );
  await assertFails(adminReturnsCol.doc("ret_xfer_1").delete());

  // New Admin claims ownerUid, edits storeName, creates return with new ownerEmail, and deletes ret_xfer_1
  await assertSucceeds(
    cashierStoreRef.update({
      ownerUid: CASHIER_UID,
      storeName: "Toko Cabang Utama Baru",
      updatedAt: new Date(Date.now() - 200),
    })
  );
  await assertSucceeds(
    cashierDb
      .collection("stores")
      .doc(MAIN_STORE_ID)
      .collection("returns")
      .doc("ret_new_admin")
      .set(
        validSharedReturnPayload(CASHIER_UID, whitelist, {
          ownerEmail: CASHIER_EMAIL,
          returnNumber: "RTR-20261202-099",
        })
      )
  );
  await assertSucceeds(
    cashierDb
      .collection("stores")
      .doc(MAIN_STORE_ID)
      .collection("returns")
      .doc("ret_xfer_1")
      .delete()
  );
});

test("Security & schema guards: reject @DocumentId field, future timestamp, ghost fields, immutable mutation, invalid status/qty, totalValue mismatch, invalid photoBase64, uppercase email", async () => {
  const adminDb = adminContext().firestore();
  const storeRef = adminDb.collection("stores").doc(MAIN_STORE_ID);
  const returnsCol = storeRef.collection("returns");

  await assertSucceeds(
    storeRef.set(validStoreWorkspacePayload(ADMIN_UID, [ADMIN_EMAIL], { migratedLegacyReturns: true }))
  );

  await assertSucceeds(
    returnsCol.doc("ret_valid").set(validSharedReturnPayload(ADMIN_UID, [ADMIN_EMAIL]))
  );

  await assertFails(
    returnsCol
      .doc("ret_bad_id")
      .set(validSharedReturnPayload(ADMIN_UID, [ADMIN_EMAIL], { id: "ret_bad_id" }))
  );

  await assertFails(
    returnsCol
      .doc("ret_ghost")
      .set(validSharedReturnPayload(ADMIN_UID, [ADMIN_EMAIL], { isAdmin: true }))
  );

  await assertFails(
    returnsCol.doc("ret_future").set(
      validSharedReturnPayload(ADMIN_UID, [ADMIN_EMAIL], {
        createdAt: new Date(Date.now() + 60000),
      })
    )
  );

  await assertFails(
    returnsCol
      .doc("ret_bad_status")
      .set(validSharedReturnPayload(ADMIN_UID, [ADMIN_EMAIL], { status: "UNKNOWN_STATUS" }))
  );

  await assertFails(
    returnsCol
      .doc("ret_bad_qty")
      .set(validSharedReturnPayload(ADMIN_UID, [ADMIN_EMAIL], { quantity: 0, totalValue: 0 }))
  );

  // Reject manipulated totalValue != quantity * unitPrice
  await assertFails(
    returnsCol.doc("ret_bad_total").set(
      validSharedReturnPayload(ADMIN_UID, [ADMIN_EMAIL], {
        quantity: 2,
        unitPrice: 112000,
        totalValue: 9999999,
      })
    )
  );

  // Reject non-Base64 injection payload in photoBase64
  await assertFails(
    returnsCol.doc("ret_bad_photo").set(
      validSharedReturnPayload(ADMIN_UID, [ADMIN_EMAIL], {
        photoBase64: "\" onerror=\"alert(1)",
      })
    )
  );

  // Reject uppercase email in store whitelist
  await assertFails(
    storeRef.update({
      allowedEmails: [ADMIN_EMAIL, "KasirUpper@Gmail.com"],
      updatedAt: new Date(Date.now() - 500),
    })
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

test("Anti-bypass & strict auth provider: reject anonymous, non-Google provider tokens, and DevTools/Inspect Element privilege escalation", async () => {
  const adminDb = adminContext().firestore();
  const storeRef = adminDb.collection("stores").doc(MAIN_STORE_ID);
  const whitelist = [ADMIN_EMAIL, CASHIER_EMAIL];

  await assertSucceeds(
    storeRef.set(
      validStoreWorkspacePayload(ADMIN_UID, whitelist, {
        migratedLegacyReturns: true,
        memberPermissions: {
          [CASHIER_EMAIL]: {
            create: true,
            edit: false,
            updateStatus: false,
            export: false,
          },
        },
      })
    )
  );
  await assertSucceeds(
    storeRef.collection("returns").doc("ret_locked_1").set(validSharedReturnPayload(ADMIN_UID, whitelist))
  );
  await assertSucceeds(
    storeRef
      .collection("return_history")
      .doc("hist_locked_1")
      .set(validSharedHistoryPayload(ADMIN_UID, "ret_locked_1", whitelist))
  );

  // 1. Anonymous & non-Google providers (even claiming admin email) must be rejected
  const anonDb = testEnv
    .authenticatedContext("anon_attacker", { firebase: { sign_in_provider: "anonymous" } })
    .firestore();
  await assertFails(anonDb.collection("stores").doc(MAIN_STORE_ID).get());
  await assertFails(anonDb.collection("public_returns").doc("probe").get());
  await assertFails(anonDb.collection("public_returns").doc("probe").set({ test: 1 }));

  const passwordSpoofDb = adminContext(ADMIN_EMAIL, true, "password").firestore();
  await assertFails(passwordSpoofDb.collection("stores").doc(MAIN_STORE_ID).get());
  await assertFails(
    passwordSpoofDb.collection("stores").doc(MAIN_STORE_ID).update({
      storeName: "Spoofed Via Password Provider",
      updatedAt: new Date(Date.now() - 400),
    })
  );

  // 2. Simulating UI bypass via browser DevTools / Inspect Element by restricted cashier
  const cashierDb = cashierContext().firestore();
  const cashierStoreRef = cashierDb.collection("stores").doc(MAIN_STORE_ID);
  const cashierRetRef = cashierStoreRef.collection("returns").doc("ret_locked_1");
  const cashierHistRef = cashierStoreRef.collection("return_history").doc("hist_locked_1");

  // Cannot unlock Kelola Toko / edit storeName / alter whitelist / self-grant permissions / transfer ownership
  await assertFails(
    cashierStoreRef.update({ storeName: "Bypass UI Store", updatedAt: new Date(Date.now() - 350) })
  );
  await assertFails(
    cashierStoreRef.update({
      allowedEmails: [ADMIN_EMAIL, CASHIER_EMAIL, STRANGER_EMAIL],
      updatedAt: new Date(Date.now() - 350),
    })
  );
  await assertFails(
    cashierStoreRef.update({
      memberPermissions: {
        [CASHIER_EMAIL]: { create: true, edit: true, updateStatus: true, export: true },
      },
      updatedAt: new Date(Date.now() - 350),
    })
  );
  await assertFails(
    cashierStoreRef.update({ ownerEmail: CASHIER_EMAIL, updatedAt: new Date(Date.now() - 350) })
  );

  // Cannot unlock hidden Delete, Edit, or Status buttons in DOM and call Firestore directly
  await assertFails(cashierRetRef.delete());
  await assertFails(cashierHistRef.delete());
  await assertFails(
    cashierRetRef.update({ itemName: "Bypass Edit", updatedAt: new Date(Date.now() - 300) })
  );
  await assertFails(
    cashierRetRef.update({ status: "COMPLETED", updatedAt: new Date(Date.now() - 300) })
  );
  await assertFails(
    cashierRetRef.update({ ownerEmail: CASHIER_EMAIL, updatedAt: new Date(Date.now() - 300) })
  );

  // Cannot forge another user's UID when creating a return
  await assertFails(
    cashierStoreRef
      .collection("returns")
      .doc("ret_forged_uid")
      .set(validSharedReturnPayload(ADMIN_UID, whitelist))
  );
});

test("Settlement & alarm fields: accept valid WRITE_OFF, deductionInvoiceNo, claimDeadlineEpochDay, salesWhatsapp and reject invalid inputs", async () => {
  const adminDb = adminContext().firestore();
  const storeRef = adminDb.collection("stores").doc(MAIN_STORE_ID);
  const whitelist = [ADMIN_EMAIL, CASHIER_EMAIL];

  await assertSucceeds(
    storeRef.set(
      validStoreWorkspacePayload(ADMIN_UID, whitelist, {
        migratedLegacyReturns: true,
        memberPermissions: {
          [CASHIER_EMAIL]: {
            create: true,
            edit: false,
            updateStatus: true,
            export: true,
          },
        },
      })
    )
  );

  // Cashier with create+updateStatus can create CREDIT_NOTE with deductionInvoiceNo, deadline, and WA number
  const cashierDb = cashierContext().firestore();
  const cashierReturnsCol = cashierDb.collection("stores").doc(MAIN_STORE_ID).collection("returns");
  const validCreditNoteRef = cashierReturnsCol.doc("ret_credit_note_1");
  await assertSucceeds(
    validCreditNoteRef.set(
      validSharedReturnPayload(CASHIER_UID, whitelist, {
        resolutionType: "CREDIT_NOTE",
        deductionInvoiceNo: "FKT-2026-8810",
        claimDeadlineEpochDay: 20795,
        salesWhatsapp: "+62 812-3456-7890",
      })
    )
  );

  // Admin can record WRITE_OFF (Hangus / Musnahkan)
  await assertSucceeds(
    storeRef
      .collection("returns")
      .doc("ret_write_off_1")
      .set(
        validSharedReturnPayload(ADMIN_UID, whitelist, {
          resolutionType: "WRITE_OFF",
          claimDeadlineEpochDay: null,
          salesWhatsapp: "",
        })
      )
  );

  // Status + compensation update with deductionInvoiceNo succeeds for cashier with updateStatus permission
  await assertSucceeds(
    validCreditNoteRef.update({
      status: "COMPLETED",
      resolutionType: "CREDIT_NOTE",
      deductionInvoiceNo: "FKT-2026-9901",
      followUpNote: "Dipakai potong nota baru",
      updatedAt: new Date(Date.now() - 200),
    })
  );

  // Invalid salesWhatsapp (script injection / letters) must fail
  await assertFails(
    cashierReturnsCol.doc("ret_bad_wa").set(
      validSharedReturnPayload(CASHIER_UID, whitelist, {
        salesWhatsapp: "javascript:alert(1)",
      })
    )
  );

  // Invalid claimDeadlineEpochDay (negative) must fail
  await assertFails(
    cashierReturnsCol.doc("ret_bad_deadline").set(
      validSharedReturnPayload(CASHIER_UID, whitelist, {
        claimDeadlineEpochDay: -5,
      })
    )
  );

  // Unknown resolutionType must fail
  await assertFails(
    cashierReturnsCol.doc("ret_bad_res").set(
      validSharedReturnPayload(CASHIER_UID, whitelist, {
        resolutionType: "BARTER_INVALID",
      })
    )
  );
});


import "dotenv/config";
import mongoose from "mongoose";

import connectDB from "../configs/db.connect.js";
import {
  SEED_DEFAULT_PASSWORD,
  assertSafeEnvironment,
  clearDatabase,
  hasExistingData,
} from "./utils/seedHelpers.js";
import { seedMasterData } from "./data/master.seed.js";
import { seedUsersAndProfiles } from "./data/users.seed.js";
import { seedRoutes } from "./data/routes.seed.js";
import { seedOperations } from "./data/operations.seed.js";
import { seedFinanceAndMaintenance } from "./data/financeAndMaintenance.seed.js";

const printDemoAccounts = () => {
  console.log("\n=== TAI KHOAN DEMO (Mat khau chung: " + SEED_DEFAULT_PASSWORD + ") ===");
  console.table([
    { Role: "admin", Email: "admin@movra.vn", Scope: "Toan he thong", Status: "active" },
    { Role: "accountant", Email: "accountant@movra.vn", Scope: "Tai chinh / Hoa don / COD", Status: "active" },
    { Role: "fleet_manager", Email: "fleet@movra.vn", Scope: "Doi xe / Tai xe / Bao tri", Status: "active" },
    { Role: "dispatcher", Email: "dispatcher.hcm@movra.vn", Scope: "Kho TP.HCM - Cat Lai", Status: "active" },
    { Role: "dispatcher", Email: "dispatcher.dn@movra.vn", Scope: "Kho Da Nang - Hoa Khanh", Status: "active" },
    { Role: "dispatcher", Email: "dispatcher.hn@movra.vn", Scope: "Kho Ha Noi - Gia Lam", Status: "active" },
    { Role: "warehouse_staff", Email: "staff.hcm@movra.vn", Scope: "Kho TP.HCM - Cat Lai", Status: "active" },
    { Role: "warehouse_staff", Email: "staff.dn@movra.vn", Scope: "Kho Da Nang - Hoa Khanh", Status: "active" },
    { Role: "warehouse_staff", Email: "staff.hn@movra.vn", Scope: "Kho Ha Noi - Gia Lam", Status: "active" },
    { Role: "driver", Email: "driver1@movra.vn .. driver7@movra.vn", Scope: "7 tai xe hoat dong (driver3 sap het han GPLX)", Status: "active" },
    { Role: "customer", Email: "customer.tech@movra.vn", Scope: "Sai Gon Tech (Net-30, 8% CK)", Status: "active" },
    { Role: "customer", Email: "customer.fashion@movra.vn", Scope: "An Nhien Fashion (Tra truoc/Vi, 3% CK)", Status: "active" },
    { Role: "customer", Email: "customer.coffee@movra.vn", Scope: "Ca Phe Cao Nguyen (Net-15, 5% CK)", Status: "active" },
    { Role: "customer", Email: "customer.pharma@movra.vn", Scope: "Duoc Pham Tam Duc (Net-30, 10% CK)", Status: "active" },
    { Role: "customer", Email: "customer.home@movra.vn", Scope: "Hoa Phat Home (Tra truoc/Vi)", Status: "active" },
    { Role: "customer", Email: "customer.mech@movra.vn", Scope: "Co Khi Viet Han (Net-15, co HD qua han)", Status: "active" },
    { Role: "accountant", Email: "accountant.cu@movra.vn", Scope: "Mau trang thai inactive", Status: "inactive" },
    { Role: "driver", Email: "driver8@movra.vn", Scope: "Mau trang thai locked/suspended", Status: "locked" },
  ]);
};

const runSeeder = async () => {
  const isFresh = process.argv.includes("--fresh");
  const startTime = Date.now();

  assertSafeEnvironment();
  await connectDB();

  const existing = await hasExistingData();
  if (existing && !isFresh) {
    console.log(
      "\n[Movra Seeder] Database da co du lieu. Khong tu dong xoa de tranh mat du lieu dang test.",
    );
    console.log(
      "[Movra Seeder] Neu ban muon xoa sach du lieu cu va seed lai tu dau, hay chay: yarn seed:fresh\n",
    );
    return;
  }

  if (isFresh) {
    console.log("[Movra Seeder] Dang xoa sach du lieu cu (--fresh)...");
    await clearDatabase();
  }

  console.log("[Movra Seeder] 1/5 Dang tao du lieu nen (kho, danh muc, bang gia, doi xe)...");
  const master = await seedMasterData();

  console.log("[Movra Seeder] 2/5 Dang tao tai khoan & ho so 7 vai tro...");
  const people = await seedUsersAndProfiles({ warehouses: master.warehouses });

  console.log("[Movra Seeder] 3/5 Dang tao mang luoi tuyen van chuyen...");
  const routeData = await seedRoutes({
    warehouses: master.warehouses,
    users: people.users,
  });

  console.log("[Movra Seeder] 4/5 Dang tao chuyen di, don hang, ton kho & danh gia...");
  const ops = await seedOperations({
    warehouses: master.warehouses,
    categories: master.categories,
    shippingRates: master.shippingRates,
    vehicles: master.vehicles,
    users: people.users,
    drivers: people.drivers,
    customers: people.customers,
    routes: routeData.routes,
    points: routeData.points,
  });

  console.log("[Movra Seeder] 5/5 Dang tao hoa don, thanh toan, vi, COD, bao tri & thong bao...");
  const fin = await seedFinanceAndMaintenance({
    warehouses: master.warehouses,
    vehicles: master.vehicles,
    users: people.users,
    drivers: people.drivers,
    customers: people.customers,
    trips: ops.trips,
    orders: ops.orders,
  });

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(2);
  console.log(`\n[Movra Seeder] Hoan tat trong ${elapsed}s!`);
  console.table({
    Warehouses: master.warehouses.all.length,
    GoodsCategories: master.categories.all.length,
    ShippingRates: master.shippingRates.all.length,
    VehicleTypes: master.vehicleTypes.all.length,
    Vehicles: master.vehicles.all.length,
    Users: people.users.all.length,
    Customers: people.customers.all.length,
    Addresses: people.addresses.length,
    Routes: routeData.routes.all.length,
    Trips: ops.counts.trips,
    Orders: ops.counts.orders,
    OrderTrackingLogs: ops.counts.orderTrackingLogs,
    Inventory: ops.counts.inventory,
    WarehouseReceipts: ops.counts.receipts,
    WarehouseIssues: ops.counts.issues,
    Feedbacks: ops.counts.feedbacks,
    FailureReasons: ops.counts.failureReasons,
    Invoices: fin.counts.invoices,
    Payments: fin.counts.payments,
    WalletTransactions: fin.counts.walletTransactions,
    CodSettlements: fin.counts.codSettlements,
    MaintenanceSchedules: fin.counts.maintenanceSchedules,
    MaintenanceLogs: fin.counts.maintenanceLogs,
    Notifications: fin.counts.notifications,
  });

  printDemoAccounts();
};

runSeeder()
  .then(async () => {
    await mongoose.disconnect();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error("[Movra Seeder] Loi khi chay seeder:", error);
    try {
      await mongoose.disconnect();
    } catch {
      // ignore disconnect errors during failure shutdown
    }
    process.exit(1);
  });

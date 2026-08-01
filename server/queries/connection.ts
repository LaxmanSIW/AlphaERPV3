import { seedDatabase } from "../db/seed";
import { db } from "../db/engine";

// Only seed demo data on a genuinely empty database (first run ever).
// Without this guard, seedDatabase() runs on EVERY app start, and it
// begins by wiping every table (clearAllData()) before inserting the
// fixed demo dataset — meaning every restart would erase all real
// buyers/transactions/users you'd entered and replace them with sample
// data. This check makes it a one-time thing.
const companyCount = (
  db.prepare(`SELECT COUNT(*) as c FROM companies`).get() as { c: number }
).c;

if (companyCount === 0) {
  seedDatabase();
}

// Re-export all JSON DB operations
export {
  findAll,
  findById,
  findOne,
  findMany,
  insert,
  update,
  remove,
  count,
  resetNextId,
} from "../db/engine";

export type {
  User,
  Buyer,
  Transaction,
  AuditLog,
  Item,
  Bill,
  Company,
  Transport,
  InsertUser,
  InsertBuyer,
  InsertTransaction,
  InsertAuditLog,
  InsertItem,
  InsertBill,
  InsertCompany,
  InsertTransport,
  BillItem,
} from "../db/types";
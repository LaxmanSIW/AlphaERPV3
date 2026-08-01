import { z } from "zod";
import { createRouter, publicQuery } from "../middleware";
import { db } from "../db/engine";
import { findAll, findById } from "../queries/connection";
import type { Buyer, Transaction } from "../queries/connection";

export const reportRouter = createRouter({
  outstanding: publicQuery
    .input(
      z.object({
        bookType: z.enum(["CC", "CS", "ALL"]).default("ALL"),
        riskLevel: z.enum(["High", "Medium", "Low", "ALL"]).default("ALL"),
        minAmount: z.number().optional(),
      }).optional()
    )
    .query(async ({ input }) => {
      const allBuyers = findAll<Buyer>("buyers").filter(b => b.id > 0);
      const allTxs = findAll<Transaction>("transactions").filter(t => !t.deleted);

      const bookFilter = input?.bookType && input?.bookType !== "ALL"
        ? (t: Transaction) => t.bookType === input.bookType
        : () => true;

      // Get parcels via bills (real bills only)
      const buyerParcelMap = new Map<number, number>();
      const billRows = db.prepare(`
        SELECT t.buyerId, COALESCE(t.parcel, 1) as parcel
        FROM transactions t
        JOIN bills b ON b.transactionId = t.id
        WHERE b.id > 0 AND t.deleted = 0
      `).all() as any[];
      for (const r of billRows) {
        buyerParcelMap.set(r.buyerId, (buyerParcelMap.get(r.buyerId) || 0) + (r.parcel || 1));
      }

      const results = [];
      for (const buyer of allBuyers) {
        const buyerTxs = allTxs.filter(t => t.buyerId === buyer.id).filter(bookFilter);
        const totalsales = buyerTxs
          .filter(t => t.transactionType === "sale")
          .reduce((sum, t) => sum + Number(t.amount), 0);
        const totalPaid = buyerTxs
          .filter(t => t.transactionType === "payment")
          .reduce((sum, t) => sum + Number(t.amount), 0);
        const outstanding = totalsales - totalPaid;
        const totalParcels = buyerParcelMap.get(buyer.id) || 0;

        if (outstanding > 0 && (!input?.minAmount || outstanding >= input.minAmount)) {
          const saleTxs = buyerTxs
            .filter(t => t.transactionType === "sale")
            .sort((a, b) => b.transactionDate.localeCompare(a.transactionDate));
          const latestTx = saleTxs[0];

          const dueDate = latestTx?.dueDate || latestTx?.transactionDate;
          const daysOverdue = dueDate
            ? Math.max(0, Math.floor((new Date().getTime() - new Date(dueDate).getTime()) / (1000 * 60 * 60 * 24)))
            : 0;

          const creditLimit = Number(buyer.creditLimit) || 0;
          const utilization = creditLimit > 0 ? outstanding / creditLimit : 0;
          let riskScore = 5;
          let riskLevel = "Medium";

          if (utilization > 0.8) { riskScore = 2; riskLevel = "High"; }
          else if (utilization > 0.4) { riskScore = 5; riskLevel = "Medium"; }
          else { riskScore = 8; riskLevel = "Low"; }

          if (input?.riskLevel && input.riskLevel !== "ALL" && riskLevel !== input.riskLevel) {
            continue;
          }

          results.push({
            buyerId: buyer.id,
            companyName: buyer.companyName,
            bookType: input?.bookType || "ALL",
            totalsales,
            totalPaid,
            outstanding,
            totalParcels,
            dueDate,
            daysOverdue,
            riskScore,
            riskLevel,
          });
        }
      }

      return results.sort((a, b) => b.outstanding - a.outstanding);
    }),

  buyerStatement: publicQuery
    .input(
      z.object({
        buyerId: z.number(),
        startDate: z.string().optional(),
        endDate: z.string().optional(),
      })
    )
    .query(async ({ input }) => {
      const buyer = findById<Buyer>("buyers", input.buyerId);
      if (!buyer) throw new Error("Buyer not found");

      let txItems = findAll<Transaction>("transactions").filter(
        t => !t.deleted && t.buyerId === input.buyerId
      );

      if (input.startDate) txItems = txItems.filter(t => t.transactionDate >= input.startDate!);
      if (input.endDate) txItems = txItems.filter(t => t.transactionDate <= input.endDate!);

      txItems.sort((a, b) => a.transactionDate.localeCompare(b.transactionDate));

      let balance = 0;
      const items = txItems.map(tx => {
        const amount = Number(tx.amount);
        const debit = tx.transactionType === "sale" ? amount : 0;
        const credit = tx.transactionType === "payment" ? amount : 0;
        balance = balance + debit - credit;

        return {
          date: tx.transactionDate,
          description: `${tx.transactionType}${tx.checkNumber ? ` (Chq: ${tx.checkNumber})` : ""}`,
          bookType: tx.bookType,
          type: tx.transactionType,
          debit,
          credit,
          balance,
          quantity: tx.totalQuantity,
        };
      });

      return {
        buyer,
        openingBalance: 0,
        items,
        closingBalance: balance,
      };
    }),

  trouserMovement: publicQuery
    .input(
      z.object({
        startDate: z.string(),
        endDate: z.string(),
        bookType: z.enum(["CC", "CS", "ALL"]).default("ALL"),
        groupBy: z.enum(["Day", "Week", "Month", "Buyer"]).default("Day"),
      })
    )
    .query(async ({ input }) => {
      const allBuyers = findAll<Buyer>("buyers");
      const bookFilter = input.bookType !== "ALL"
        ? (t: Transaction) => t.bookType === input.bookType
        : () => true;

      let txItems = findAll<Transaction>("transactions").filter(
        t => !t.deleted && t.transactionType === "sale" && t.includeInReporting &&
        t.transactionDate >= input.startDate && t.transactionDate <= input.endDate
      ).filter(bookFilter);

      if (input.groupBy === "Buyer") {
        const buyerMap = new Map<number, { cc: number; cs: number; total: number }>();

        for (const tx of txItems) {
          const existing = buyerMap.get(tx.buyerId) || { cc: 0, cs: 0, total: 0 };
          const qty = tx.totalQuantity || 0;
          existing.total += qty;
          if (tx.bookType === "CC") existing.cc += qty;
          else existing.cs += qty;
          buyerMap.set(tx.buyerId, existing);
        }

        const results = [];
        let cumulative = 0;
        for (const [buyerId, data] of buyerMap) {
          cumulative += data.total;
          const buyerInfo = allBuyers.find(b => b.id === buyerId);
          results.push({
            buyer: buyerInfo?.companyName || `Buyer ${buyerId}`,
            ccQuantity: data.cc,
            csQuantity: data.cs,
            total: data.total,
            cumulative,
          });
        }

        const totalPieces = results.reduce((sum, r) => sum + r.total, 0);
        return {
          items: results,
          summary: {
            totalPieces,
            averagePerDay: Math.round(totalPieces / Math.max(1, results.length)),
            peakDay: results.length > 0 ? results.reduce((a, b) => a.total > b.total ? a : b).buyer : "",
            peakCount: results.length > 0 ? Math.max(...results.map(r => r.total)) : 0,
          },
        };
      }

      const grouped = new Map<string, { cc: number; cs: number; total: number }>();

      for (const tx of txItems) {
        const date = new Date(tx.transactionDate);
        let key: string;

        if (input.groupBy === "Week") {
          const weekStart = new Date(date);
          weekStart.setDate(date.getDate() - date.getDay());
          key = weekStart.toISOString().split("T")[0];
        } else if (input.groupBy === "Month") {
          key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-01`;
        } else {
          key = tx.transactionDate;
        }

        const existing = grouped.get(key) || { cc: 0, cs: 0, total: 0 };
        const qty = tx.totalQuantity || 0;
        existing.total += qty;
        if (tx.bookType === "CC") existing.cc += qty;
        else existing.cs += qty;
        grouped.set(key, existing);
      }

      const sortedKeys = Array.from(grouped.keys()).sort();
      let cumulative = 0;
      const items = sortedKeys.map(key => {
        const data = grouped.get(key)!;
        cumulative += data.total;
        return {
          date: key,
          ccQuantity: data.cc,
          csQuantity: data.cs,
          total: data.total,
          cumulative,
        };
      });

      const totalPieces = items.reduce((sum, r) => sum + r.total, 0);
      const days = Math.max(1, sortedKeys.length);

      return {
        items,
        summary: {
          totalPieces,
          averagePerDay: Math.round(totalPieces / days),
          peakDay: items.length > 0 ? items.reduce((a, b) => a.total > b.total ? a : b).date : "",
          peakCount: items.length > 0 ? Math.max(...items.map(r => r.total)) : 0,
        },
      };
    }),

  salesPeriod: publicQuery
    .input(
      z.object({
        period: z.enum(["Monthly", "Weekly"]).default("Monthly"),
        paymentType: z.enum(["ALL", "CC", "CS"]).default("ALL"),
        startDate: z.string().optional(),
        endDate: z.string().optional(),
        buyerId: z.number().optional(),
      })
    )
    .query(async ({ input }) => {
      const now = new Date();

      let effectiveStart = input.startDate;
      let effectiveEnd = input.endDate;

      if (!effectiveStart) {
        const d = new Date();
        if (input.period === "Monthly") { d.setMonth(d.getMonth() - 11); d.setDate(1); }
        else { d.setDate(d.getDate() - 77); }
        effectiveStart = d.toISOString().split("T")[0];
      }
      if (!effectiveEnd) {
        effectiveEnd = now.toISOString().split("T")[0];
      }

      const bookFilter = input.paymentType !== "ALL"
        ? (t: Transaction) => t.bookType === input.paymentType
        : () => true;

      let txItems = findAll<Transaction>("transactions").filter(
        t => !t.deleted && t.transactionDate >= effectiveStart! && t.transactionDate <= effectiveEnd!
      ).filter(bookFilter);

      if (input.buyerId) {
        txItems = txItems.filter(t => t.buyerId === input.buyerId);
      }

      txItems.sort((a, b) => a.transactionDate.localeCompare(b.transactionDate));

      const grouped = new Map<string, { ccsales: number; cssales: number; totalsales: number; totalpayments: number }>();

      for (const tx of txItems) {
        const date = new Date(tx.transactionDate);
        let key: string;

        if (input.period === "Weekly") {
          const weekStart = new Date(date);
          weekStart.setDate(date.getDate() - date.getDay());
          key = weekStart.toISOString().split("T")[0];
        } else {
          key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
        }

        const existing = grouped.get(key) || { ccsales: 0, cssales: 0, totalsales: 0, totalpayments: 0 };
        const amount = Number(tx.amount);

        if (tx.transactionType === "sale") {
          existing.totalsales += amount;
          if (tx.bookType === "CC") existing.ccsales += amount;
          else existing.cssales += amount;
        } else if (tx.transactionType === "payment") {
          existing.totalpayments += amount;
        }

        grouped.set(key, existing);
      }

      const sortedKeys = Array.from(grouped.keys()).sort();
      const items = sortedKeys.map(key => {
        const data = grouped.get(key)!;
        let periodLabel: string;

        if (input.period === "Weekly") {
          const d = new Date(key);
          periodLabel = `${d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" })} - ${new Date(d.getTime() + 6 * 24 * 60 * 60 * 1000).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}`;
        } else {
          const [year, month] = key.split("-");
          const d = new Date(parseInt(year), parseInt(month) - 1);
          periodLabel = d.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
        }

        return {
          period: periodLabel,
          rawKey: key,
          ccsales: Math.round(data.ccsales * 100) / 100,
          cssales: Math.round(data.cssales * 100) / 100,
          totalsales: Math.round(data.totalsales * 100) / 100,
          totalpayments: Math.round(data.totalpayments * 100) / 100,
          netAmount: Math.round((data.totalsales - data.totalpayments) * 100) / 100,
        };
      });

      const totalsales = items.reduce((sum, i) => sum + i.totalsales, 0);
      const totalpayments = items.reduce((sum, i) => sum + i.totalpayments, 0);

      return {
        items,
        summary: {
          totalsales: Math.round(totalsales * 100) / 100,
          totalpayments: Math.round(totalpayments * 100) / 100,
          netAmount: Math.round((totalsales - totalpayments) * 100) / 100,
          periodCount: items.length,
        },
      };
    }),

  itemPerformance: publicQuery
    .input(
      z.object({
        startDate: z.string().optional(),
        endDate: z.string().optional(),
      }).optional()
    )
    .query(async ({ input }) => {
      // Get bill items joined with item details
      let sql = `
        SELECT bi.itemId, i.name, i.hsnCode, bi.qty, bi.listPrice, bi.discountPercent, bi.taxPercent, bi.amount, b.billDate
        FROM billItems bi
        JOIN items i ON i.id = bi.itemId
        JOIN bills b ON b.id = bi.billId
        WHERE b.id > 0
      `;
      const params: any[] = [];

      if (input?.startDate) {
        sql += ` AND b.billDate >= ?`;
        params.push(input.startDate);
      }
      if (input?.endDate) {
        sql += ` AND b.billDate <= ?`;
        params.push(input.endDate);
      }

      const rows = db.prepare(sql).all(...params) as any[];

      const perfMap = new Map<number, {
        itemId: number; name: string; hsnCode: string;
        totalQty: number; totalsales: number; totalDiscount: number;
        totalTax: number; totalRevenue: number;
      }>();

      for (const r of rows) {
        let entry = perfMap.get(r.itemId);
        if (!entry) {
          entry = { itemId: r.itemId, name: r.name || "Unknown", hsnCode: r.hsnCode || "N/A", totalQty: 0, totalsales: 0, totalDiscount: 0, totalTax: 0, totalRevenue: 0 };
          perfMap.set(r.itemId, entry);
        }

        const qty = r.qty || 0;
        const listPrice = Number(r.listPrice) || 0;
        const gross = listPrice * qty;
        const discPercent = Number(r.discountPercent) || 0;
        const discAmt = gross * (discPercent / 100);
        const taxable = gross - discAmt;
        const taxPercent = Number(r.taxPercent) || 0;
        const taxAmt = taxable * (taxPercent / 100);
        const finalAmt = Number(r.amount) || (taxable + taxAmt);

        entry.totalQty += qty;
        entry.totalsales += gross;
        entry.totalDiscount += discAmt;
        entry.totalTax += taxAmt;
        entry.totalRevenue += finalAmt;
      }

      const results = Array.from(perfMap.values()).map(r => ({
        ...r,
        totalsales: Math.round(r.totalsales * 100) / 100,
        totalDiscount: Math.round(r.totalDiscount * 100) / 100,
        totalTax: Math.round(r.totalTax * 100) / 100,
        totalRevenue: Math.round(r.totalRevenue * 100) / 100,
      }));

      return results.sort((a, b) => b.totalQty - a.totalQty);
    }),

  gstTaxReport: publicQuery
    .input(
      z.object({
        startDate: z.string().optional(),
        endDate: z.string().optional(),
      }).optional()
    )
    .query(async ({ input }) => {
      let sql = `SELECT * FROM bills WHERE id > 0`;
      const params: any[] = [];

      if (input?.startDate) { sql += ` AND billDate >= ?`; params.push(input.startDate); }
      if (input?.endDate) { sql += ` AND billDate <= ?`; params.push(input.endDate); }

      const bills = db.prepare(sql).all(...params) as any[];

      const grouped = new Map<string, {
        month: string; billCount: number; taxableAmount: number;
        cgst: number; sgst: number; igst: number;
        totalTax: number; totalAmount: number;
      }>();

      for (const bill of bills) {
        const dateObj = new Date(bill.billDate);
        if (isNaN(dateObj.getTime())) continue;
        const monthKey = `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, "0")}`;

        const existing = grouped.get(monthKey) || {
          month: monthKey, billCount: 0, taxableAmount: 0,
          cgst: 0, sgst: 0, igst: 0, totalTax: 0, totalAmount: 0,
        };

        const subtotal = Number(bill.subtotal) || 0;
        const discount = Number(bill.discountAmount) || 0;
        const taxable = subtotal - discount;
        const cgst = Number(bill.cgstAmount) || 0;
        const sgst = Number(bill.sgstAmount) || 0;
        const igst = Number(bill.igstAmount) || 0;
        const tax = Number(bill.totalTax) || 0;
        const total = taxable + tax;

        existing.billCount += 1;
        existing.taxableAmount += taxable;
        existing.cgst += cgst;
        existing.sgst += sgst;
        existing.igst += igst;
        existing.totalTax += tax;
        existing.totalAmount += total;

        grouped.set(monthKey, existing);
      }

      const results = Array.from(grouped.values()).map(r => {
        const [year, month] = r.month.split("-");
        const d = new Date(parseInt(year), parseInt(month) - 1);
        const monthName = d.toLocaleDateString("en-IN", { month: "long", year: "numeric" });

        return {
          monthKey: r.month,
          period: monthName,
          billCount: r.billCount,
          taxableAmount: Math.round(r.taxableAmount * 100) / 100,
          cgst: Math.round(r.cgst * 100) / 100,
          sgst: Math.round(r.sgst * 100) / 100,
          igst: Math.round(r.igst * 100) / 100,
          totalTax: Math.round(r.totalTax * 100) / 100,
          totalAmount: Math.round(r.totalAmount * 100) / 100,
        };
      });

      return results.sort((a, b) => b.monthKey.localeCompare(a.monthKey));
    }),

  transportPerformance: publicQuery
    .input(
      z.object({
        startDate: z.string().optional(),
        endDate: z.string().optional(),
      }).optional()
    )
    .query(async ({ input }) => {
      // Get bills with transport info via the billDetails view
      let sql = `SELECT * FROM billDetails WHERE billId > 0`;
      const params: any[] = [];

      if (input?.startDate) { sql += ` AND billDate >= ?`; params.push(input.startDate); }
      if (input?.endDate) { sql += ` AND billDate <= ?`; params.push(input.endDate); }

      const bills = db.prepare(sql).all(...params) as any[];
      const allTransports = db.prepare(`SELECT id, name, vehicleNumber, phone FROM transports`).all() as any[];

      const results = [];
      for (const t of allTransports) {
        const tBills = bills.filter(b => b.transportId === t.id);
        const totalShipments = tBills.length;
        const totalGoodsValue = tBills.reduce((sum, b) => sum + ((b.subtotal || 0) + (b.totalTax || 0) + (b.roundOff || 0)), 0);
        const totalTaxable = tBills.reduce((sum, b) => sum + ((b.subtotal || 0) - (b.discountAmount || 0)), 0);
        // Get parcels from the associated transactions
        const txnIds = tBills.map(b => b.transactionId);
        const totalParcels = txnIds.length > 0
          ? (db.prepare(`SELECT COALESCE(SUM(COALESCE(parcel, 1)), 0) as p FROM transactions WHERE id IN (${txnIds.map(() => '?').join(',')}) AND deleted = 0`).get(...txnIds) as any)?.p || 0
          : 0;

        results.push({
          transportId: t.id,
          name: t.name,
          vehicleNumber: t.vehicleNumber,
          contactPhone: t.phone,
          totalShipments,
          totalGoodsValue,
          totalTaxable,
          totalParcels,
        });
      }

      const unassignedBills = bills.filter(b => !b.transportId);
      if (unassignedBills.length > 0) {
        const totalGoodsValue = unassignedBills.reduce((sum, b) => sum + ((b.subtotal || 0) + (b.totalTax || 0) + (b.roundOff || 0)), 0);
        const totalTaxable = unassignedBills.reduce((sum, b) => sum + ((b.subtotal || 0) - (b.discountAmount || 0)), 0);
        const txnIds = unassignedBills.map(b => b.transactionId);
        const totalParcels = txnIds.length > 0
          ? (db.prepare(`SELECT COALESCE(SUM(COALESCE(parcel, 1)), 0) as p FROM transactions WHERE id IN (${txnIds.map(() => '?').join(',')}) AND deleted = 0`).get(...txnIds) as any)?.p || 0
          : 0;
        results.push({
          transportId: 0,
          name: "Direct / Buyer Pick-up",
          vehicleNumber: "N/A",
          contactPhone: "N/A",
          totalShipments: unassignedBills.length,
          totalGoodsValue,
          totalTaxable,
          totalParcels,
        });
      }

      return results.sort((a, b) => b.totalShipments - a.totalShipments);
    }),

  itemMovement: publicQuery
    .input(
      z.object({
        startDate: z.string().optional(),
        endDate: z.string().optional(),
      }).optional()
    )
    .query(async ({ input }) => {
      // CC bills: get from billItems joined with items
      let billSql = `
        SELECT bi.itemId, i.name, i.hsnCode, bi.qty, bi.listPrice, bi.discountPercent, bi.taxPercent, bi.amount, b.billDate
        FROM billItems bi
        JOIN items i ON i.id = bi.itemId
        JOIN bills b ON b.id = bi.billId
        WHERE b.id > 0
      `;
      const params: any[] = [];

      if (input?.startDate) { billSql += ` AND b.billDate >= ?`; params.push(input.startDate); }
      if (input?.endDate) { billSql += ` AND b.billDate <= ?`; params.push(input.endDate); }

      const billItemRows = db.prepare(billSql).all(...params) as any[];

      // CS sales from transactions (no bill) - already have billItem entries with dummy bill 0
      // Get them from billItems where billId = 0
      let csSql = `
        SELECT bi.itemId, i.name, i.hsnCode, bi.qty, bi.listPrice, bi.discountPercent, bi.taxPercent, bi.amount
        FROM billItems bi
        JOIN items i ON i.id = bi.itemId
        WHERE bi.billId = 0
      `;
      // Filter CS transactions by date using the associated transaction
      // Since dummy bill has no date, we get CS sale transactions and match their quantities
      let csTxSql = `SELECT t.id, t.totalQuantity, t.amount, t.transactionDate
        FROM transactions t
        WHERE t.deleted = 0 AND t.transactionType = 'sale' AND t.bookType = 'CS' AND t.includeInReporting = 1
        AND NOT EXISTS (SELECT 1 FROM bills b WHERE b.transactionId = t.id AND b.id > 0)
      `;
      const csParams: any[] = [];
      if (input?.startDate) { csTxSql += ` AND t.transactionDate >= ?`; csParams.push(input.startDate); }
      if (input?.endDate) { csTxSql += ` AND t.transactionDate <= ?`; csParams.push(input.endDate); }

      const csTxRows = db.prepare(csTxSql).all(...csParams) as any[];

      const movementMap = new Map<string, {
        name: string; hsnCode: string; totalQty: number;
        totalsales: number; totalDiscount: number; totalTax: number; totalRevenue: number;
      }>();

      // Add CS Trousers movement
      let csQty = 0;
      let csRevenue = 0;
      for (const tx of csTxRows) {
        csQty += tx.totalQuantity || 0;
        csRevenue += Number(tx.amount) || 0;
      }
      if (csQty > 0) {
        movementMap.set("CS-Trousers", {
          name: "CS-Trousers", hsnCode: "62034200",
          totalQty: csQty, totalsales: csRevenue, totalDiscount: 0, totalTax: 0, totalRevenue: csRevenue,
        });
      }

      // Add CC bill items
      for (const r of billItemRows) {
        const itemName = r.name || `Item ${r.itemId}`;
        let entry = movementMap.get(itemName);
        if (!entry) {
          entry = { name: itemName, hsnCode: r.hsnCode || "N/A", totalQty: 0, totalsales: 0, totalDiscount: 0, totalTax: 0, totalRevenue: 0 };
          movementMap.set(itemName, entry);
        }

        const qty = r.qty || 0;
        const listPrice = Number(r.listPrice) || 0;
        const gross = listPrice * qty;
        const discPercent = Number(r.discountPercent) || 0;
        const discAmt = gross * (discPercent / 100);
        const taxable = gross - discAmt;
        const taxPercent = Number(r.taxPercent) || 0;
        const taxAmt = taxable * (taxPercent / 100);
        const finalAmt = Number(r.amount) || (taxable + taxAmt);

        entry.totalQty += qty;
        entry.totalsales += gross;
        entry.totalDiscount += discAmt;
        entry.totalTax += taxAmt;
        entry.totalRevenue += finalAmt;
      }

      const results = Array.from(movementMap.values()).map(r => ({
        ...r,
        totalsales: Math.round(r.totalsales * 100) / 100,
        totalDiscount: Math.round(r.totalDiscount * 100) / 100,
        totalTax: Math.round(r.totalTax * 100) / 100,
        totalRevenue: Math.round(r.totalRevenue * 100) / 100,
      }));

      return results.sort((a, b) => b.totalQty - a.totalQty);
    }),
});

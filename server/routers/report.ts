import { z } from "zod";
import { createRouter, publicQuery } from "../middleware";
import { findAll, findById, findMany } from "../queries/connection";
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
      const allBuyers = findAll<Buyer>("buyers");
      const allTxs = findAll<Transaction>("transactions").filter(t => !t.deleted);
      const allBills = findAll<any>("bills") || [];

      const bookFilter = input?.bookType && input.bookType !== "ALL"
        ? (t: Transaction) => t.bookType === input.bookType
        : () => true;

      const results = [];
      for (const buyer of allBuyers) {
        const buyerTxs = allTxs.filter(t => t.buyerId === buyer.id).filter(bookFilter);
        const totalsales = buyerTxs
          .filter(t => t.transactionType === "sale")
          .reduce((sum, t) => sum + parseFloat(t.amount), 0);
        const totalPaid = buyerTxs
          .filter(t => t.transactionType === "payment")
          .reduce((sum, t) => sum + parseFloat(t.amount), 0);
        const outstanding = totalsales - totalPaid;

        const buyerBills = allBills.filter(b => b.buyerId === buyer.id);
        const totalParcels = buyerBills.reduce((sum, b) => sum + (b.parcel !== undefined ? (b.parcel ?? 1) : 1), 0);

        if (outstanding > 0 && (!input?.minAmount || outstanding >= input.minAmount)) {
          // Get latest due date
          const saleTxs = buyerTxs
            .filter(t => t.transactionType === "sale")
            .sort((a, b) => b.transactionDate.localeCompare(a.transactionDate));
          const latestTx = saleTxs[0];

          const dueDate = latestTx?.dueDate || latestTx?.transactionDate;
          const daysOverdue = dueDate
            ? Math.max(0, Math.floor((new Date().getTime() - new Date(dueDate).getTime()) / (1000 * 60 * 60 * 24)))
            : 0;

          // Calculate risk
          const creditLimit = parseFloat(buyer.creditLimit || "0");
          const utilization = creditLimit > 0 ? outstanding / creditLimit : 0;
          let riskScore = 5;
          let riskLevel = "Medium";

          if (utilization > 0.8) {
            riskScore = 2;
            riskLevel = "High";
          } else if (utilization > 0.4) {
            riskScore = 5;
            riskLevel = "Medium";
          } else {
            riskScore = 8;
            riskLevel = "Low";
          }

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
        const amount = parseFloat(tx.amount);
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

      // Day/Week/Month grouping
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
        if (input.period === "Monthly") {
          d.setMonth(d.getMonth() - 11);
          d.setDate(1);
        } else {
          d.setDate(d.getDate() - 77);
        }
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
        const amount = parseFloat(tx.amount);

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
      const allBills = findAll<any>("bills") || [];
      const allItems = findAll<any>("items") || [];

      let filteredBills = allBills;
      if (input?.startDate) {
        filteredBills = filteredBills.filter(b => b.billDate >= input.startDate!);
      }
      if (input?.endDate) {
        filteredBills = filteredBills.filter(b => b.billDate <= input.endDate!);
      }

      const perfMap = new Map<number, {
        itemId: number;
        name: string;
        hsnCode: string;
        totalQty: number;
        totalsales: number;
        totalDiscount: number;
        totalTax: number;
        totalRevenue: number;
      }>();

      for (const item of allItems) {
        perfMap.set(item.id, {
          itemId: item.id,
          name: item.name,
          hsnCode: item.hsnCode,
          totalQty: 0,
          totalsales: 0,
          totalDiscount: 0,
          totalTax: 0,
          totalRevenue: 0,
        });
      }

      for (const bill of filteredBills) {
        for (const line of bill.items || []) {
          let entry = perfMap.get(line.itemId);
          if (!entry) {
            entry = {
              itemId: line.itemId,
              name: line.name || "Unknown Item",
              hsnCode: line.hsnCode || "N/A",
              totalQty: 0,
              totalsales: 0,
              totalDiscount: 0,
              totalTax: 0,
              totalRevenue: 0,
            };
            perfMap.set(line.itemId, entry);
          }

          const qty = line.qty || 0;
          const listPrice = parseFloat(line.listPrice) || 0;
          const gross = listPrice * qty;
          const discPercent = parseFloat(line.discountPercent) || 0;
          const discAmt = gross * (discPercent / 100);
          const taxable = gross - discAmt;
          const taxPercent = parseFloat(line.taxPercent) || 0;
          const taxAmt = taxable * (taxPercent / 100);
          const finalAmt = parseFloat(line.amount) || (taxable + taxAmt);

          entry.totalQty += qty;
          entry.totalsales += gross;
          entry.totalDiscount += discAmt;
          entry.totalTax += taxAmt;
          entry.totalRevenue += finalAmt;
        }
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
      const allBills = findAll<any>("bills") || [];

      let filteredBills = allBills;
      if (input?.startDate) {
        filteredBills = filteredBills.filter(b => b.billDate >= input.startDate!);
      }
      if (input?.endDate) {
        filteredBills = filteredBills.filter(b => b.billDate <= input.endDate!);
      }

      const grouped = new Map<string, {
        month: string;
        billCount: number;
        taxableAmount: number;
        cgst: number;
        sgst: number;
        igst: number;
        totalTax: number;
        totalAmount: number;
      }>();

      for (const bill of filteredBills) {
        const dateObj = new Date(bill.billDate);
        if (isNaN(dateObj.getTime())) continue;
        const monthKey = `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, "0")}`;

        const existing = grouped.get(monthKey) || {
          month: monthKey,
          billCount: 0,
          taxableAmount: 0,
          cgst: 0,
          sgst: 0,
          igst: 0,
          totalTax: 0,
          totalAmount: 0,
        };

        const subtotal = parseFloat(bill.subtotal) || 0;
        const discount = parseFloat(bill.discountAmount) || 0;
        const taxable = subtotal - discount;
        const cgst = parseFloat(bill.cgstAmount) || 0;
        const sgst = parseFloat(bill.sgstAmount) || 0;
        const igst = parseFloat(bill.igstAmount) || 0;
        const tax = parseFloat(bill.totalTax) || 0;
        const total = parseFloat(bill.totalAmount) || 0;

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
      const allBills = findAll<any>("bills") || [];
      const allTransports = findAll<any>("transports") || [];

      let filteredBills = allBills;
      if (input?.startDate) {
        filteredBills = filteredBills.filter(b => b.billDate >= input.startDate!);
      }
      if (input?.endDate) {
        filteredBills = filteredBills.filter(b => b.billDate <= input.endDate!);
      }

      const results = [];
      for (const t of allTransports) {
        const tBills = filteredBills.filter(b => b.transportId === t.id);
        const totalShipments = tBills.length;
        const totalGoodsValue = tBills.reduce((sum, b) => sum + (parseFloat(b.totalAmount) || 0), 0);
        const totalTaxable = tBills.reduce((sum, b) => sum + ((parseFloat(b.subtotal) || 0) - (parseFloat(b.discountAmount) || 0)), 0);
        const totalParcels = tBills.reduce((sum, b) => sum + (b.parcel !== undefined ? (b.parcel ?? 1) : 1), 0);

        results.push({
          transportId: t.id,
          name: t.name,
          vehicleNumber: t.vehicleNumber,
          contactPhone: t.contactPhone,
          totalShipments,
          totalGoodsValue,
          totalTaxable,
          totalParcels,
        });
      }

      const unassignedBills = filteredBills.filter(b => !b.transportId);
      if (unassignedBills.length > 0) {
        const totalGoodsValue = unassignedBills.reduce((sum, b) => sum + (parseFloat(b.totalAmount) || 0), 0);
        const totalTaxable = unassignedBills.reduce((sum, b) => sum + ((parseFloat(b.subtotal) || 0) - (parseFloat(b.discountAmount) || 0)), 0);
        const totalParcels = unassignedBills.reduce((sum, b) => sum + (b.parcel !== undefined ? (b.parcel ?? 1) : 1), 0);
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
      const allBills = findAll<any>("bills") || [];
      const allTxs = findAll<Transaction>("transactions") || [];

      let filteredBills = allBills;
      if (input?.startDate) {
        filteredBills = filteredBills.filter(b => b.billDate >= input.startDate!);
      }
      if (input?.endDate) {
        filteredBills = filteredBills.filter(b => b.billDate <= input.endDate!);
      }

      let csTxs = allTxs.filter(t => !t.deleted && t.transactionType === "sale" && t.bookType === "CS" && t.includeInReporting);
      if (input?.startDate) {
        csTxs = csTxs.filter(t => t.transactionDate >= input.startDate!);
      }
      if (input?.endDate) {
        csTxs = csTxs.filter(t => t.transactionDate <= input.endDate!);
      }

      const movementMap = new Map<string, {
        name: string;
        hsnCode: string;
        totalQty: number;
        totalsales: number;
        totalDiscount: number;
        totalTax: number;
        totalRevenue: number;
      }>();

      let csQty = 0;
      let csRevenue = 0;
      for (const tx of csTxs) {
        csQty += tx.totalQuantity || 0;
        csRevenue += parseFloat(tx.amount) || 0;
      }

      movementMap.set("CS-Trousers", {
        name: "CS-Trousers",
        hsnCode: "62034200",
        totalQty: csQty,
        totalsales: csRevenue,
        totalDiscount: 0,
        totalTax: 0,
        totalRevenue: csRevenue,
      });

      for (const bill of filteredBills) {
        for (const line of bill.items || []) {
          const itemName = line.name || `Item ${line.itemId}`;
          let entry = movementMap.get(itemName);
          if (!entry) {
            entry = {
              name: itemName,
              hsnCode: line.hsnCode || "N/A",
              totalQty: 0,
              totalsales: 0,
              totalDiscount: 0,
              totalTax: 0,
              totalRevenue: 0,
            };
            movementMap.set(itemName, entry);
          }

          const qty = line.qty || 0;
          const listPrice = parseFloat(line.listPrice) || 0;
          const gross = listPrice * qty;
          const discPercent = parseFloat(line.discountPercent) || 0;
          const discAmt = gross * (discPercent / 100);
          const taxable = gross - discAmt;
          const taxPercent = parseFloat(line.taxPercent) || 0;
          const taxAmt = taxable * (taxPercent / 100);
          const finalAmt = parseFloat(line.amount) || (taxable + taxAmt);

          entry.totalQty += qty;
          entry.totalsales += gross;
          entry.totalDiscount += discAmt;
          entry.totalTax += taxAmt;
          entry.totalRevenue += finalAmt;
        }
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

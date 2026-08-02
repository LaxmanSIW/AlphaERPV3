import { z } from "zod";
import { createRouter, publicQuery } from "../middleware";
import { db } from "../db/engine";
import { getTableConfig } from "../tableview/tableConfig";
import { getTableData } from "../tableview/workflowData";

export const tableRouter = createRouter({
  // Fetch table configuration (columns, labels, sort/filter settings, etc.)
  config: publicQuery
    .input(
      z.object({
        tableName: z.string().min(1),
      })
    )
    .query(async ({ input }) => {
      const config = getTableConfig(input.tableName);
      if (!config) {
        throw new Error(`Table '${input.tableName}' not found`);
      }
      return config;
    }),

  // Fetch table data rows
  data: publicQuery
    .input(
      z.object({
        tableName: z.string().min(1),
        // Optional filtering, sorting, pagination – ready for future extension
        filters: z.record(z.string(), z.string()).optional(),
        sortBy: z.string().optional(),
        sortOrder: z.enum(["asc", "desc"]).default("asc"),
        page: z.number().int().positive().default(1),
        pageSize: z.number().int().positive().default(50),
      })
    )
    .query(async ({ input }) => {
      const rows = getTableData(input.tableName, input);
      return {
        data: rows,
        total: rows.length,   // replace with actual count if pagination is added
        page: input.page,
        pageSize: input.pageSize,
      };
    }),
});
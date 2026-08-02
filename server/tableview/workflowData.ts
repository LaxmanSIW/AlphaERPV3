import { db } from "../db/engine";  // your existing database engine

export interface DataQueryInput {
  tableName: string;
  filters?: Record<string, string>;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export function getTableData(tableName: string, input: DataQueryInput): any[] {
  // Static example data – replace with real DB queries as needed
  if (tableName === "workflows") {
    // To use real DB, uncomment:
    // return db.prepare("SELECT * FROM workflows").all();

    return [
      {
        id: 1,
        name: "1DM_DDM2_IBES2_PriceS",
        isNew: true,
        appMne: "1DR",
        status: "success",
        lifespan: "enabled",
        severity: "critical",
        startedOn: "7/28/2026 6:35:14 PM",
        endedOn: "7/28/2026 6:42:20 PM",
        duration: "00:07:06",
        lastLaunch: "7/28/2026 5:40:51 PM",
        nextLaunch: "8/1/2026 10:00:14 PM",
        sla: 2400,
        running: "No",
      },
      {
        id: 2,
        name: "1DM_DDM2_APAC_PriceReq",
        isNew: false,
        appMne: "1DR",
        status: "pending",
        lifespan: "enabled",
        severity: "major",
        startedOn: "7/29/2026 8:15:00 AM",
        endedOn: "7/29/2026 8:45:30 AM",
        duration: "00:30:30",
        lastLaunch: "7/29/2026 8:10:00 AM",
        nextLaunch: "8/2/2026 9:00:00 AM",
        sla: 1800,
        running: "Yes",
      },
    ];
  } else if (tableName === "items") {
    // Example data for the items table
    return [
      { id: 101, name: "Widget A", price: 29.99, status: "active", createdAt: "2026-07-15" },
      { id: 102, name: "Gadget B", price: 49.50, status: "inactive", createdAt: "2026-06-20" },
      { id: 103, name: "Tool C", price: 15.00, status: "pending", createdAt: "2026-07-30" },
    ];
  }

  return [];
}
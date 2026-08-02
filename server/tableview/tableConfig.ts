export interface ColumnConfig {
  key: string;
  label: string;
  width?: string;
  sortable?: boolean;
  filterable?: boolean;
  type?: "text" | "number" | "date";
  valueMode?: "dynamic" | "predefined";
  replaceWithIcon?: boolean;
  options?: { value: string; label: string; icon?: string; textColor?: string }[];
}

export interface TableConfig {
  tableTitle: string;
  columns: ColumnConfig[];
}

const tableConfigs: Record<string, TableConfig> = {
  workflows: {
    tableTitle: "Workflow List View",
    columns: [
      {
        key: "name",
        label: "Name",
        width: "370px",
        sortable: true,
        filterable: true,
        type: "text",
        valueMode: "dynamic",
      },
      {
        key: "appMne",
        label: "App MNE",
        width: "110px",
        sortable: true,
        filterable: true,
        type: "text",
        valueMode: "dynamic",
      },
      {
        key: "status",
        label: "Status",
        width: "110px",
        sortable: true,
        filterable: true,
        type: "text",
        valueMode: "dynamic",
      },
      {
        key: "running",
        label: "Running",
        width: "110px",
        sortable: true,
        filterable: true,
        type: "text",
        valueMode: "dynamic",
      },
      {
        key: "startedOn",
        label: "Started On",
        width: "190px",
        sortable: true,
        filterable: true,
        type: "date",
        valueMode: "dynamic",
      },
      {
        key: "endedOn",
        label: "Ended On",
        width: "190px",
        sortable: true,
        filterable: true,
        type: "date",
        valueMode: "dynamic",
      },
      {
        key: "duration",
        label: "Duration",
        width: "120px",
        sortable: true,
        filterable: true,
        type: "text",
        valueMode: "dynamic",
      },
      {
        key: "lastLaunch",
        label: "Last Launch",
        width: "190px",
        sortable: true,
        filterable: true,
        type: "date",
        valueMode: "dynamic",
      },
      {
        key: "nextLaunch",
        label: "Next Launch",
        width: "190px",
        sortable: true,
        filterable: true,
        type: "date",
        valueMode: "dynamic",
      },
      {
        key: "sla",
        label: "SLA (s)",
        width: "100px",
        sortable: true,
        filterable: true,
        type: "number",
        valueMode: "dynamic",
      },
      {
        key: "lifespan",
        label: "Lifespan",
        width: "110px",
        sortable: true,
        filterable: true,
        type: "text",
        valueMode: "predefined",
        replaceWithIcon: true,
        options: [
          { value: "enabled", label: "Enabled", icon: "♣️", textColor: "text-[#cfd7df]" },
          { value: "disabled", label: "Disabled", icon: "♣️", textColor: "text-red-400" },
          { value: "archived", label: "Archived", icon: "♣️", textColor: "text-slate-300" },
        ],
      },
      {
        key: "severity",
        label: "Severity",
        width: "110px",
        sortable: true,
        filterable: true,
        type: "text",
        valueMode: "predefined",
        replaceWithIcon: true,
        options: [
          { value: "critical", label: "Critical", icon: "♣️", textColor: "text-[#ff5a12]" },
          { value: "major", label: "Major", icon: "♣️", textColor: "text-yellow-400" },
          { value: "minor", label: "Minor", icon: "♣️", textColor: "text-blue-400" },
        ],
      },
    ],
  },

  // New example table: items
  items: {
    tableTitle: "Items Inventory",
    columns: [
      {
        key: "name",
        label: "Name",
        width: "200px",
        sortable: true,
        filterable: true,
        type: "text",
        valueMode: "dynamic",
      },
      {
        key: "price",
        label: "Price",
        width: "100px",
        sortable: true,
        filterable: true,
        type: "number",
        valueMode: "dynamic",
      },
      {
        key: "status",
        label: "Status",
        width: "120px",
        sortable: true,
        filterable: true,
        type: "text",
        valueMode: "predefined",
        replaceWithIcon: true,
        options: [
          { value: "active", label: "Active", icon: "✅", textColor: "text-green-500" },
          { value: "inactive", label: "Inactive", icon: "❌", textColor: "text-red-500" },
          { value: "pending", label: "Pending", icon: "⏳", textColor: "text-yellow-500" },
        ],
      },
      {
        key: "createdAt",
        label: "Created",
        width: "150px",
        sortable: true,
        filterable: true,
        type: "date",
        valueMode: "dynamic",
      },
    ],
  },
};

export function getTableConfig(tableName: string): TableConfig | undefined {
  return tableConfigs[tableName];
}
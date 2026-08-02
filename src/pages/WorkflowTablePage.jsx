import { useEffect, useState } from 'react';
import ReusableTable from '../components/ReusableTable';
import { trpc } from "@/providers/trpc";

export  function WorkflowTablePage() {
  // We fetch configuration and data for a specific table name.
  const tableName = "workflows";

  const {
    data: configData,
    isLoading: configLoading,
    error: configError,
  } = trpc.tableView.config.useQuery({ tableName });

  const {
    data: tableData,
    isLoading: dataLoading,
    error: dataError,
  } = trpc.tableView.data.useQuery({ tableName });

  // Unify loading / error states
  const loading = configLoading || dataLoading;
  const errorMessage =
    configError?.message || dataError?.message || "";

  const columns = configData?.columns ?? [];
  const rows = tableData?.data ?? [];
  const tableTitle = configData?.tableTitle || "Workflow List";

  const handleRowAction = (row) => {
    console.log("Row action clicked", row);
    // implement actual row action logic here
  };

  return (
    <ReusableTable
      title={tableTitle}
      columns={columns}
      data={rows}
      loading={loading}
      errorMessage={errorMessage}
      initialPageSize={50}
      rowAction={handleRowAction}
    />
  );
}
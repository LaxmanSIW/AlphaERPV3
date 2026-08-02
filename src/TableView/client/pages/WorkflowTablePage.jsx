import { useEffect, useState } from 'react';
import ReusableTable from '../components/ReusableTable';
import { getTableConfig, getTableData } from '../services/tableService';

export default function WorkflowTablePage() {
  const [tableTitle, setTableTitle] = useState('Workflow List');
  const [columns, setColumns] = useState([]);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    let mounted = true;

    async function load() {
      try {
        setLoading(true);
        setErrorMessage('');

        const config = await getTableConfig();
        if (!mounted) return;

        setTableTitle(config.tableTitle || 'Workflow List');
        setColumns(config.columns || []);

        const data = await getTableData(config.dataEndpoint);
        if (!mounted) return;

        setRows(data);
      } catch (error) {
        console.error(error);
        if (mounted) {
          setErrorMessage(error.message || 'Failed to load data.');
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    load();

    return () => {
      mounted = false;
    };
  }, []);

  const handleRowAction = (row) => {
    console.log('Row action clicked', row);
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
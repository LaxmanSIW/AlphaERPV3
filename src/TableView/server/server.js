const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// ---------- Table Configuration ----------
const tableConfig = {
tableTitle: 'Workflow List View',
  dataEndpoint: '/api/workflows/data',
  columns: [
    // Basic info columns (from fourth snippet)
    {
      key: 'name',
      label: 'Name',
      width: '370px',
      sortable: true,
      filterable: true,
      type: 'text',
      valueMode: 'dynamic'
    },
    {
      key: 'appMne',
      label: 'App MNE',
      width: '110px',
      sortable: true,
      filterable: true,
      type: 'text',
      valueMode: 'dynamic'
    },
    {
      key: 'status',
      label: 'Status',
      width: '110px',
      sortable: true,
      filterable: true,
      type: 'text',
      valueMode: 'dynamic'
    },
    {
      key: 'running',
      label: 'Running',
      width: '110px',
      sortable: true,
      filterable: true,
      type: 'text',
      valueMode: 'dynamic'
    },
    // Date & duration columns (from second snippet)
    {
      key: 'startedOn',
      label: 'Started On',
      width: '190px',
      sortable: true,
      filterable: true,
      type: 'date',
      valueMode: 'dynamic'
    },
    {
      key: 'endedOn',
      label: 'Ended On',
      width: '190px',
      sortable: true,
      filterable: true,
      type: 'date',
      valueMode: 'dynamic'
    },
    {
      key: 'duration',
      label: 'Duration',
      width: '120px',
      sortable: true,
      filterable: true,
      type: 'text',
      valueMode: 'dynamic'
    },
    {
      key: 'lastLaunch',
      label: 'Last Launch',
      width: '190px',
      sortable: true,
      filterable: true,
      type: 'date',
      valueMode: 'dynamic'
    },
    {
      key: 'nextLaunch',
      label: 'Next Launch',
      width: '190px',
      sortable: true,
      filterable: true,
      type: 'date',
      valueMode: 'dynamic'
    },
    {
      key: 'sla',
      label: 'SLA (s)',
      width: '100px',
      sortable: true,
      filterable: true,
      type: 'number',
      valueMode: 'dynamic'
    },
    // Lifespan column with icon replacement (from third snippet)
    {
      key: 'lifespan',
      label: 'Lifespan',
      width: '110px',
      sortable: true,
      filterable: true,
      type: 'text',
      valueMode: 'predefined',
      replaceWithIcon: true,
      options: [
        {
          value: 'enabled',
          label: 'Enabled',
          icon: '♣️',
          textColor: 'text-[#cfd7df]'
        },
        {
          value: 'disabled',
          label: 'Disabled',
          icon: '♣️',
          textColor: 'text-red-400'
        },
        {
          value: 'archived',
          label: 'Archived',
          icon: '♣️',
          textColor: 'text-slate-300'
        }
      ]
    },
    // Severity column with icon replacement (from third snippet)
    {
      key: 'severity',
      label: 'Severity',
      width: '110px',
      sortable: true,
      filterable: true,
      type: 'text',
      valueMode: 'predefined',
      replaceWithIcon: true,
      options: [
        {
          value: 'critical',
          label: 'Critical',
          icon: '♣️',
          textColor: 'text-[#ff5a12]'
        },
        {
          value: 'major',
          label: 'Major',
          icon: '♣️',
          textColor: 'text-yellow-400'
        },
        {
          value: 'minor',
          label: 'Minor',
          icon: '♣️',
          textColor: 'text-blue-400'
        }
      ]
    }
  ]
};

// ---------- Workflow Data ----------
const workflows = [
  {
    id: 1,
    name: '1DM_DDM2_IBES2_PriceS',
    isNew: true,
    appMne: '1DR',
    status: 'success',
    lifespan: 'enabled',
    severity: 'critical',
    startedOn: '7/28/2026 6:35:14 PM',
    endedOn: '7/28/2026 6:42:20 PM',
    duration: '00:07:06',
    lastLaunch: '7/28/2026 5:40:51 PM',
    nextLaunch: '8/1/2026 10:00:14 PM',
    sla: 2400,
    running: 'No'   // added for completeness
  },
  {
    id: 2,
    name: '1DM_DDM2_APAC_PriceReq',
    isNew: false,
    appMne: '1DR',
    status: 'pending',
    lifespan: 'enabled',
    severity: 'major',
    startedOn: '7/29/2026 8:15:00 AM',
    endedOn: '7/29/2026 8:45:30 AM',
    duration: '00:30:30',
    lastLaunch: '7/29/2026 8:10:00 AM',
    nextLaunch: '8/2/2026 9:00:00 AM',
    sla: 1800,
    running: 'Yes'
  }
];


// API routes
app.get('/api/workflows/config', (req, res) => {
  res.json(tableConfig);
});

app.get('/api/workflows/data', (req, res) => {
  res.json({
    success: true,
    total: workflows.length,
    data: workflows
  });
});

// Serve static files from the Vite build output
app.use(express.static(path.join(__dirname, '../client/dist')));

// Catch-all: serve index.html for any non-API route (SPA fallback)
app.get('*', (req, res) => {
  const filePath = path.join(__dirname, '../client/dist/index.html');
  res.sendFile(filePath, (err) => {
    if (err) {
      res.status(404).json({ message: 'Client build not found. Run npm run build --prefix client first.' });
    }
  });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
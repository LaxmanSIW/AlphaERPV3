const BASE_API_URL = 'http://localhost:3000/api';

export async function getTableConfig() {
  const response = await fetch(`${BASE_API_URL}/workflows/config`);
  if (!response.ok) {
    throw new Error('Failed to load table config');
  }
  return response.json();
}

export async function getTableData(endpoint) {
  const normalizedEndpoint = endpoint.startsWith('http')
    ? endpoint
    : `http://localhost:3000${endpoint}`;
  const response = await fetch(normalizedEndpoint);
  if (!response.ok) {
    throw new Error('Failed to load table data');
  }
  const json = await response.json();
  return json.data ?? [];
}
/**
 * Makes a POST request to an API endpoint.
 *
 * @param {string} url - The API endpoint URL.
 * @param {object} data - The JSON payload to send.
 * @param {string|null} authToken - Optional Bearer token for authentication.
 * @returns {Promise<object>} - The parsed JSON response.
 */
async function postRequest(url, data, authToken = null) {
  // Build headers
  const headers = {
    'Content-Type': 'application/json',
  };

  // If an auth token is provided, add the Authorization header
  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }

  // Prepare the request options
  const options = {
    method: 'POST',
    headers: headers,
    body: JSON.stringify(data), // Convert payload to JSON string
  };

  try {
    const response = await fetch(url, options);

    // Check if the response is successful (status 2xx)
    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`HTTP error! status: ${response.status} - ${errorText}`);
    }

    // Parse the JSON response
    const result = await response.json();
    return result;
  } catch (error) {
    console.error('POST request failed:', error.message);
    throw error; // Re-throw so the caller can handle it
  }
}

// ==================== EXAMPLE USAGE ====================

// Example 1: POST without authentication
async function exampleWithoutAuth() {
  const url = 'http://localhost:3000/api/trpc/audit';
  const payload = {
   page: 1,
    limit: 25,
    action:"ALL"
  };

  console.log('📤 Sending POST without auth...');
  try {
    const response = await postRequest(url, payload);
    console.log('✅ Response (no auth):', response);
  } catch (err) {
    console.error('❌ Error (no auth):', err);
  }
}

/* // Example 2: POST with authentication (Bearer token)
async function exampleWithAuth() {
  const url = 'https://api.example.com/secure-endpoint';
  const payload = {
    action: 'update',
    value: 42,
  };
  const authToken = 'your-secret-token-here'; // Replace with real token

  console.log('📤 Sending POST with auth...');
  try {
    const response = await postRequest(url, payload, authToken);
    console.log('✅ Response (with auth):', response);
  } catch (err) {
    console.error('❌ Error (with auth):', err);
  }
}
*/
// Run the examples
(async () => {
  await exampleWithoutAuth();
 // await exampleWithAuth();
})(); 
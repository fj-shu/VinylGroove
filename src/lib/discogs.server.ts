const GATEWAY_URL = 'https://connector-gateway.lovable.dev/udc_discogs';

// Only public catalog fields leave this helper; account/collection data is never requested.
export async function discogsRequest<T>(path: string): Promise<T> {
  const gatewayKey = process.env['LOVABLE_API_KEY'];
  const connectionKey = process.env['UDC_DISCOGS_API_KEY'];
  if (!gatewayKey || !connectionKey) throw new Error('Discogs connection is not configured.');
  const response = await fetch(`${GATEWAY_URL}${path}`, {
    headers: { Authorization: `Bearer ${gatewayKey}`, 'X-Connection-Api-Key': connectionKey,
      'User-Agent': 'VinylGroove/1.0 +https://spinning-record-atlas.lovable.app' },
  });
  if (!response.ok) {
    const body = await response.text();
    console.error(`Discogs request failed [${response.status}]: ${body}`);
    throw new Error(`Discogs request failed [${response.status}]: ${body}`);
  }
  return response.json() as Promise<T>;
}
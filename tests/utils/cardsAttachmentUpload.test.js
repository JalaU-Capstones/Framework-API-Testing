jest.mock('../../src/config/configuration', () => ({
  trelloBaseUrl: 'http://127.0.0.1',
  trelloWorkspaceId: '',
}));
const http = require('node:http');
const client = require('../../src/api/trelloClient');
const {
  addScopeAttachment,
} = require('../integration/cards/cardsScopeAttachment');

it('uploads only literal fixture content to the owned card without external URLs', async () => {
  const original = client.defaults.baseURL;
  let captured;
  const server = http.createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    captured = {
      path: request.url,
      type: request.headers['content-type'],
      body: Buffer.concat(chunks).toString(),
    };
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ id: 'owned-attachment' }));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  client.defaults.baseURL = `http://127.0.0.1:${server.address().port}`;
  try {
    expect(
      (await addScopeAttachment({ mockMode: false }, 'owned-card')).data.id
    ).toBe('owned-attachment');
    expect(captured.path).toBe('/cards/owned-card/attachments');
    expect(captured.type).toMatch(/^multipart\/form-data; boundary=/);
    expect(captured.body).toContain('Owned integration fixture');
    expect(captured.body).toContain('filename="scope-attachment.txt"');
    expect(captured.body).not.toMatch(/https?:\/\/|TRELLO_|token=/);
  } finally {
    client.defaults.baseURL = original;
    await new Promise((resolve) => server.close(resolve));
  }
});

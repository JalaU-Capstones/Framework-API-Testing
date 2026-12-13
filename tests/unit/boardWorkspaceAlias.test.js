jest.mock('../../src/api/trelloClient', () => ({ get: jest.fn() }));
jest.mock('../../src/config/configuration', () => ({
  trelloWorkspaceId: 'sqe3grupo2',
}));
const client = require('../../src/api/trelloClient');
const {
  getConfiguredWorkspace,
} = require('../../src/utils/integrationWorkspace');

test('resolves only the approved exact workspace alias', async () => {
  client.get.mockResolvedValueOnce({
    data: {
      id: 'canonical-id',
      name: 'sqe3grupo2',
      displayName: 'Grupo 2',
    },
  });
  await expect(getConfiguredWorkspace()).resolves.toMatchObject({
    id: 'canonical-id',
  });
  client.get.mockResolvedValueOnce({
    data: {
      id: 'canonical-id',
      name: 'another-workspace',
      displayName: 'Grupo 2',
    },
  });
  await expect(getConfiguredWorkspace()).rejects.toThrow(
    /configured workspace/
  );
});

test.each(['', null, 123])(
  'rejects invalid canonical workspace ID %s',
  async (id) => {
    client.get.mockResolvedValueOnce({
      data: { id, name: 'sqe3grupo2', displayName: 'Grupo 2' },
    });
    await expect(getConfiguredWorkspace()).rejects.toThrow(
      /configured workspace/
    );
  }
);

jest.mock('../../src/api/trelloClient', () => ({
  delete: jest.fn(),
  post: jest.fn(),
}));

jest.mock('../../src/utils/logger', () => ({
  createTestLogEntry: jest.fn((entry) => entry),
  logTestEvent: jest.fn(),
}));

const trelloClient = require('../../src/api/trelloClient');
const {
  cleanupLabels,
  createTestLabel,
  deleteTestLabel,
} = require('../../src/hooks');
const { buildLabelPayload } = require('../../src/utils/testDataFactory');

beforeEach(() => {
  jest.clearAllMocks();
  trelloClient.post.mockResolvedValue({ data: { id: 'label-123' } });
  trelloClient.delete.mockResolvedValue({ data: { deleted: true } });
});

describe('[type:unit][area:labels][importance:high][suite:regression][suite:crud] Labels payload fixtures', () => {
  it('Should build a label payload with the default color', () => {
    expect(
      buildLabelPayload({ name: 'Regression', idBoard: 'board-123' })
    ).toEqual({
      name: 'Regression',
      idBoard: 'board-123',
      color: 'green',
    });
  });

  it('Should preserve an explicitly selected color', () => {
    expect(
      buildLabelPayload({
        name: 'Critical',
        idBoard: 'board-123',
        color: 'red',
      })
    ).toEqual({
      name: 'Critical',
      idBoard: 'board-123',
      color: 'red',
    });
  });
});

describe('[type:unit][area:labels][importance:high][suite:regression][suite:crud][suite:lifecycle] Labels lifecycle hooks', () => {
  it('Should create a label on the requested board when valid fields are provided', async () => {
    await createTestLabel({
      name: 'Regression',
      boardId: 'board-123',
      color: 'blue',
    });

    expect(trelloClient.post).toHaveBeenCalledWith('/labels', null, {
      params: {
        name: 'Regression',
        idBoard: 'board-123',
        color: 'blue',
      },
    });
  });

  it('Should use the default color when no color is provided', async () => {
    await createTestLabel({ name: 'Default color', boardId: 'board-123' });

    expect(trelloClient.post).toHaveBeenCalledWith('/labels', null, {
      params: {
        name: 'Default color',
        idBoard: 'board-123',
        color: 'green',
      },
    });
  });

  it('Should reject an empty board identifier without making a request', async () => {
    await expect(
      createTestLabel({ name: 'Invalid label', boardId: '' })
    ).rejects.toThrow('boardId must be a non-empty string');

    expect(trelloClient.post).not.toHaveBeenCalled();
  });

  it('Should clean each unique label once when identifiers contain duplicates', async () => {
    await expect(
      cleanupLabels(['label-123', 'label-123', null, 'label-456'])
    ).resolves.toEqual([{ deleted: true }, { deleted: true }]);

    expect(trelloClient.delete).toHaveBeenNthCalledWith(1, '/labels/label-123');
    expect(trelloClient.delete).toHaveBeenNthCalledWith(2, '/labels/label-456');
  });

  it('Should encode a label identifier when deleting the label', async () => {
    await deleteTestLabel('label/123');

    expect(trelloClient.delete).toHaveBeenCalledWith('/labels/label%2F123');
  });
});

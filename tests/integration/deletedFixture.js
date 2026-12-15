const { deleteTrackedResource } = require('../../src/hooks/hookUtils');

// Missing-resource mutation targets must originate from this execution.
async function deletedFixture(type, createResource) {
  const resource = await createResource();
  if (typeof resource?.id !== 'string' || !resource.id) {
    throw new Error('Created fixture did not contain an ID');
  }
  await deleteTrackedResource(
    type,
    resource.id,
    `/${type}/${encodeURIComponent(resource.id)}`
  );
  return resource.id;
}

module.exports = { deletedFixture };

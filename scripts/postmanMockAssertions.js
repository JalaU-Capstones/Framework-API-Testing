const { createMockResponseName } = require('./postmanResponseExample');
const {
  addMockHeaders,
  addMockHelperSelectors,
  getHelperResponseSelectors,
  setCollectionVariable,
} = require('./postmanMockCollection');

const RESPONSE_NAME_HEADER = 'x-mock-response-name';

function mockTestScript(item) {
  const example = item.response?.[0] || {};
  const expectedCode = Number(example.code) || 200;
  const contentType =
    example.header?.find(
      ({ key }) => String(key).toLowerCase() === 'content-type'
    )?.value || '';
  const responseName = createMockResponseName(item.name);
  const selectorTest = JSON.stringify(
    `Mock response selector is set for ${item.name}`
  );
  const statusTest = JSON.stringify(
    `Mock response status matches the saved example for ${item.name}`
  );
  const payloadTest = JSON.stringify(
    `Mock response payload matches its media type for ${item.name}`
  );
  return [
    `pm.test(${selectorTest}, () => {`,
    `  pm.expect(pm.request.headers.get("${RESPONSE_NAME_HEADER}")).to.eql(${JSON.stringify(responseName)});`,
    '});',
    `pm.test(${statusTest}, () => {`,
    `  pm.expect(pm.response.code).to.eql(${expectedCode});`,
    '});',
    `pm.test(${payloadTest}, () => {`,
    `  if (${JSON.stringify(/json/i.test(contentType))} && pm.response.text()) {`,
    '    pm.expect(() => pm.response.json()).not.to.throw();',
    '  }',
    '});',
  ];
}

function replaceDynamicValues(script) {
  if (script?.exec) {
    script.exec = script.exec.map((line) =>
      line.replace(/Date\.now\(\)/g, '"mock"')
    );
  }
}

function configureMockCollection(collection, baseUrl) {
  setCollectionVariable(collection, 'baseUrl', baseUrl);
  addMockHeaders(collection);
  setCollectionVariable(
    collection,
    'mockResponseRoutes',
    JSON.stringify(getHelperResponseSelectors(collection))
  );
  addMockHelperSelectors(collection);
  for (const event of collection.event || []) {
    replaceDynamicValues(event.script);
  }
  for (const variable of collection.variable || []) {
    if (typeof variable.value === 'string') {
      variable.value = variable.value.replace(/Date\.now\(\)/g, '"mock"');
    }
  }
  function visit(items, inHooksFolder = false) {
    for (const item of items || []) {
      if (Array.isArray(item.item)) {
        visit(item.item, inHooksFolder || item.name === 'Hooks');
        continue;
      }
      for (const event of item.event || []) {
        if (event.listen === 'test' && item.request?.method) {
          event.script.exec = [
            'const mockTest = (name, callback) => String(name).startsWith("Mock response ") ? pm.test(name, callback) : true;',
            ...(event.script.exec || []).map((line) =>
              line.replace(/\bpm\.test\s*\(/g, 'mockTest(')
            ),
            ...mockTestScript(item),
          ];
        } else {
          replaceDynamicValues(event.script);
        }
      }
    }
  }
  visit(collection.item);
  return collection;
}

module.exports = { configureMockCollection, mockTestScript };

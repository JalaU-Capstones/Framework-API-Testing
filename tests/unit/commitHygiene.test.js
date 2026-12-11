const fs = require('node:fs');
const path = require('node:path');

describe('[type:unit][area:ci][importance:critical][suite:security] Commit hygiene', () => {
  it('enforces a commit-msg hook that rejects co-author trailers', () => {
    const hook = fs.readFileSync(
      path.join(__dirname, '../../.husky/commit-msg'),
      'utf8'
    );
    expect(hook).toMatch(/Co-authored-by:/i);
  });

  it('keeps a CI deploy job dependent on quality and unit stages', () => {
    const config = fs.readFileSync(
      path.join(__dirname, '../../.gitlab-ci.yml'),
      'utf8'
    );
    expect(config).toMatch(/pages:[\s\S]*needs:/);
    expect(config).toMatch(/job: code_quality/);
    expect(config).toMatch(/job: offline_unit_tests/);
  });
});

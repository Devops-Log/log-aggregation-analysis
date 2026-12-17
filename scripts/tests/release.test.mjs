import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const script = fileURLToPath(new URL('../release.mjs', import.meta.url));
const env = {
  BUILD_NUMBER: '42',
  CI_BUILD_NUMBER: '42',
  COMMIT_SHA: 'a'.repeat(40),
  RELEASE_TAG: 'split-ci-42-aaaaaaaaaaaa',
  BACKEND_DIGEST: 'sha256:' + 'b'.repeat(64),
  FRONTEND_DIGEST: 'sha256:' + 'c'.repeat(64),
};

function run(action, input, overrides) {
  return spawnSync(process.execPath, [script, action], {
    encoding: 'utf8', input, env: { ...env, ...overrides },
  });
}

test('CI output gives CD exactly one newline-terminated pair for shell read', () => {
  const created = run('create');
  assert.equal(created.status, 0, created.stderr);
  const refs = run('refs', created.stdout);
  assert.equal(refs.status, 0, refs.stderr);
  assert.equal(refs.stdout,
    `city2484/centrallog-backend@${env.BACKEND_DIGEST} city2484/centrallog-frontend@${env.FRONTEND_DIGEST}\n`);
});

test('CI rejects missing digests and mismatched tags before archiving', () => {
  for (const override of [{ BACKEND_DIGEST: '' }, { RELEASE_TAG: 'split-ci-42-cccccccccccc' }]) {
    const result = run('create', undefined, override);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
  }
});

test('CD emits no references for mismatched or malformed metadata', () => {
  const release = JSON.parse(run('create').stdout);
  for (const change of [
    { buildNumber: '43' },
    { releaseTag: 'split-ci-43-aaaaaaaaaaaa' },
    { commitSha: 'd'.repeat(40) },
    { frontendRepository: 'other/frontend' },
    { backendDigest: [env.BACKEND_DIGEST] },
    { frontendDigest: 'sha256:bad' },
    { buildTimestamp: null },
  ]) {
    const result = run('refs', JSON.stringify({ ...release, ...change }));
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
  }
});

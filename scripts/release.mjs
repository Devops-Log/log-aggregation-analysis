import { readFileSync } from 'node:fs';

const backend = 'city2484/centrallog-backend';
const frontend = 'city2484/centrallog-frontend';
const env = process.env;

function validate(release, buildNumber) {
  const digest = value => typeof value === 'string' && /^sha256:[a-f0-9]{64}$/.test(value);
  if (!release || typeof buildNumber !== 'string' || !/^[1-9][0-9]*$/.test(buildNumber) ||
      release.buildNumber !== buildNumber ||
      typeof release.commitSha !== 'string' || !/^[a-f0-9]{40}$/.test(release.commitSha) ||
      release.releaseTag !== `split-ci-${buildNumber}-${release.commitSha.slice(0, 12)}` ||
      release.backendRepository !== backend || release.frontendRepository !== frontend ||
      !digest(release.backendDigest) || !digest(release.frontendDigest) ||
      typeof release.buildTimestamp !== 'string' || !Number.isFinite(Date.parse(release.buildTimestamp))) {
    throw new Error('Invalid release metadata or CI build mismatch');
  }
}

if (process.argv[2] === 'create') {
  const release = {
    commitSha: env.COMMIT_SHA,
    buildNumber: env.BUILD_NUMBER,
    releaseTag: env.RELEASE_TAG,
    backendRepository: backend,
    backendDigest: env.BACKEND_DIGEST,
    frontendRepository: frontend,
    frontendDigest: env.FRONTEND_DIGEST,
    buildTimestamp: new Date().toISOString(),
  };
  validate(release, env.BUILD_NUMBER);
  console.log(JSON.stringify(release, null, 2));
} else if (process.argv[2] === 'refs') {
  const release = JSON.parse(readFileSync(0, 'utf8'));
  validate(release, env.CI_BUILD_NUMBER);
  // The deployment shell reads one newline-terminated pair of validated references.
  console.log(`${backend}@${release.backendDigest} ${frontend}@${release.frontendDigest}`);
} else {
  throw new Error('Expected create or refs');
}

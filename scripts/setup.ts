/**
 * `npm run setup`: creates .env and the secret files that compose.yaml needs.
 * Existing files are never changed, so it is safe to run again.
 */
import { randomBytes } from 'node:crypto';
import {
  appendFileSync,
  chmodSync,
  constants,
  copyFileSync,
  mkdirSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join, relative } from 'node:path';

const root = join(import.meta.dirname, '..');
const secretsDir = join(root, 'infra', 'secrets');

const secrets = [
  'postgres_owner_password',
  'postgres_app_password',
  'postgres_monitor_password',
  'ticket_secrets',
  'grafana_admin_password',
];

function isExistsError(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'EEXIST';
}

/** Runs `create`, which must fail when the file exists. */
function createOnce(path: string, create: () => void): boolean {
  const name = relative(root, path).replaceAll('\\', '/');
  try {
    create();
  } catch (error) {
    if (!isExistsError(error)) throw error;
    console.log(`kept     ${name}`);
    return false;
  }
  console.log(`created  ${name}`);
  return true;
}

// Containers run as other users than you, and Docker mounts each file on its own. So the
// files are readable, and the folder around them is closed to everyone else on this machine.
mkdirSync(secretsDir, { recursive: true });
chmodSync(secretsDir, 0o700);
for (const name of secrets) {
  const path = join(secretsDir, name);
  createOnce(path, () => {
    writeFileSync(path, randomBytes(32).toString('base64url'), { flag: 'wx' });
    chmodSync(path, 0o644);
  });
}

const env = join(root, '.env');
const createdEnv = createOnce(env, () => {
  copyFileSync(join(root, '.env.example'), env, constants.COPYFILE_EXCL);
});
if (createdEnv && process.platform === 'linux') {
  // The log collector's proxy must be in the group that owns the Docker socket.
  const socket = statSync('/var/run/docker.sock', { throwIfNoEntry: false });
  if (socket) appendFileSync(env, `\nDOCKER_GID=${socket.gid}\n`);
}

console.log('\nNext: docker compose up -d --build');

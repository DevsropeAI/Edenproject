import {createHash,createHmac,randomBytes,scrypt,timingSafeEqual} from 'node:crypto';
import {mkdirSync,readFileSync,renameSync,rmdirSync,unlinkSync,writeFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {dirname,join,resolve} from 'node:path';
import {promisify} from 'node:util';

export const sessionCookie = 'eden_admin_session';
export const sessionSeconds = 8 * 60 * 60;
export const minimumPasswordLength = 12;
export const maximumPasswordLength = 256;
const digest = value => createHash('sha256').update(value).digest();
const equal = (a, b) => timingSafeEqual(digest(a), digest(b));
const derivePassword = promisify(scrypt);
const scryptOptions = {N:32768,r:8,p:3,maxmem:64*1024*1024};
const credentialPath = () => resolve(/* turbopackIgnore: true */ process.env.EDEN_ADMIN_CREDENTIAL_FILE ||
  join(homedir(),'.qualitycopilot-admin','credential.json'));

function credential(file = credentialPath()) {
  let raw;
  try {
    raw = readFileSync(/* turbopackIgnore: true */ file,'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const password = process.env.EDEN_ADMIN_PASSWORD;
    return password ? {password,version:password} : null;
  }
  const state = JSON.parse(raw);
  if (state?.format !== 1 || !/^[a-f0-9]{32}$/.test(state.salt ?? '') ||
    !/^[a-f0-9]{64}$/.test(state.hash ?? '') || !/^[a-f0-9]{64}$/.test(state.version ?? '')) {
    throw Error('Invalid admin credential file.');
  }
  return state;
}

async function matches(password,state) {
  if (typeof password !== 'string' || !password.length || password.length > 1024) return false;
  if (state.password) return equal(password,state.password);
  const hash = await derivePassword(password,Buffer.from(state.salt,'hex'),32,scryptOptions);
  return timingSafeEqual(hash,Buffer.from(state.hash,'hex'));
}

function signature(expiry,version) {
  return createHmac('sha256',process.env.EDEN_ADMIN_KEY).update(expiry+':'+version).digest('hex');
}

export async function authenticateAdmin(username,password) {
  if (!process.env.EDEN_ADMIN_KEY) return {error:'config'};
  const state = credential();
  if (!state) return {error:'config'};
  if (username !== 'admin' || !(await matches(password,state))) return {error:'credentials'};
  const expiry = String(Date.now() + sessionSeconds * 1000);
  return {session:expiry+'.'+signature(expiry,state.version)};
}

function validFor(value,state) {
  if (typeof value !== 'string' || !process.env.EDEN_ADMIN_KEY || !state) return false;
  const [expiry, mac, extra] = value.split('.');
  return extra === undefined && /^\d{1,15}$/.test(expiry) && Number(expiry) > Date.now() &&
    /^[a-f0-9]{64}$/.test(mac ?? '') && equal(mac,signature(expiry,state.version));
}

export function validSession(value) {
  if (!value || !process.env.EDEN_ADMIN_KEY) return false;
  try {
    return validFor(value,credential());
  } catch {
    return false;
  }
}

export async function changeAdminPassword(session,currentPassword,newPassword,confirmation) {
  const file = credentialPath();
  const state = credential(file);
  if (!validFor(session,state)) return 'session';
  if (typeof newPassword !== 'string' || newPassword.length < minimumPasswordLength ||
    newPassword.length > maximumPasswordLength || !newPassword.trim()) return 'length';
  if (newPassword !== confirmation) return 'mismatch';
  if (!(await matches(currentPassword,state))) return 'current';
  if (equal(currentPassword,newPassword)) return 'same';

  const salt = randomBytes(16);
  const hash = await derivePassword(newPassword,salt,32,scryptOptions);
  const record = {format:1,salt:salt.toString('hex'),hash:hash.toString('hex'),version:randomBytes(32).toString('hex')};
  const lock = file+'.lock';
  const pending = file+'.'+randomBytes(16).toString('hex')+'.tmp';
  mkdirSync(dirname(file),{recursive:true,mode:0o700});
  try {
    mkdirSync(lock,{mode:0o700});
  } catch (error) {
    if (error.code === 'EEXIST') return 'busy';
    throw error;
  }
  try {
    // Check again under the lock because another request may have rotated it.
    if (!validFor(session,credential(file))) return 'session';
    writeFileSync(pending,JSON.stringify(record),{mode:0o600,flag:'wx',flush:true});
    renameSync(pending,file);
    return null;
  } finally {
    try { unlinkSync(pending); } catch {}
    try { rmdirSync(lock); } catch {}
  }
}
